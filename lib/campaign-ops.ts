import "server-only";
import type { Campaign } from "@prisma/client";
import { audienceWhere, hasAudience, type Audience } from "./crm";
import { db } from "./db";
import { notAlreadyReceived, sameFamilyRecipients } from "./dedupe";

/** Contacts joignables par une campagne (jamais les désinscrits, adresses invalides, « ne plus contacter »). */
export const REACHABLE = { unsubscribed: false, bounced: false, doNotContact: false } as const;

/** Campagnes auxquelles on peut encore ajouter des contacts. */
export const OPEN_STATUSES = ["brouillon", "programmee", "envoi", "pause", "envoyee"];

/**
 * Nombre total de destinataires prévus : contacts déjà ajoutés à la campagne
 * + contacts de l'audience (listes, catégories…) qui n'y sont pas encore.
 */
export async function plannedRecipients(c: Pick<Campaign, "id" | "audience" | "family" | "allowResend" | "subject">) {
  const a = (c.audience ?? {}) as Audience;
  const outside = { recipients: { none: { campaignId: c.id } } };
  const [already, fromAudience, duplicates] = await Promise.all([
    db.campaignRecipient.count({ where: { campaignId: c.id, status: { not: "ignore" } } }),
    hasAudience(a) ? db.contact.count({ where: { AND: [audienceWhere(a), outside, notAlreadyReceived(c)] } }) : 0,
    // Contacts de l'audience écartés parce qu'ils ont déjà reçu ce message via une autre campagne.
    hasAudience(a) && !c.allowResend ? db.contact.count({ where: { AND: [audienceWhere(a), outside, { recipients: { some: sameFamilyRecipients(c) } }] } }) : 0,
  ]);
  return { already, fromAudience, total: already + fromAudience, duplicates };
}

/**
 * Ajoute des contacts à une campagne (brouillon, programmée, en cours, en pause ou terminée).
 * Une campagne terminée repart automatiquement pour les nouveaux venus.
 */
export async function addContactsToCampaign(campaignId: string, contactIds: string[], author?: string) {
  const c = await db.campaign.findUniqueOrThrow({ where: { id: campaignId } });
  if (!OPEN_STATUSES.includes(c.status)) return { added: 0, skipped: 0, already: 0, dup: 0 };
  const ids = [...new Set(contactIds)];
  const reachable = (await db.contact.findMany({ where: { id: { in: ids }, ...REACHABLE }, select: { id: true } })).map((x) => x.id);
  const ok = (await db.contact.findMany({ where: { id: { in: reachable }, ...notAlreadyReceived(c) }, select: { id: true } })).map((x) => x.id);
  const dup = reachable.length - ok.length;
  const existing = new Set((await db.campaignRecipient.findMany({ where: { campaignId, contactId: { in: ok } }, select: { contactId: true } })).map((r) => r.contactId));
  const fresh = ok.filter((id) => !existing.has(id));
  if (fresh.length) {
    await db.campaignRecipient.createMany({ data: fresh.map((contactId) => ({ campaignId, contactId })), skipDuplicates: true });
    if (c.status === "envoyee") await db.campaign.update({ where: { id: campaignId }, data: { status: "envoi", finishedAt: null } });
    if (fresh.length <= 50)
      await db.activity.createMany({ data: fresh.map((contactId) => ({ contactId, type: "campagne", title: `Ajouté à la campagne « ${c.name} »`, author: author ?? null })) });
  }
  return { added: fresh.length, skipped: ids.length - reachable.length, already: existing.size, dup };
}
