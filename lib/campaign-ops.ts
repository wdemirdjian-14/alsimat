import "server-only";
import type { Campaign } from "@prisma/client";
import { audienceWhere, hasAudience, type Audience } from "./crm";
import { db } from "./db";

/** Contacts joignables par une campagne (jamais les désinscrits, adresses invalides, « ne plus contacter »). */
export const REACHABLE = { unsubscribed: false, bounced: false, doNotContact: false } as const;

/** Campagnes auxquelles on peut encore ajouter des contacts. */
export const OPEN_STATUSES = ["brouillon", "programmee", "envoi", "pause", "envoyee"];

/**
 * Nombre total de destinataires prévus : contacts déjà ajoutés à la campagne
 * + contacts de l'audience (listes, catégories…) qui n'y sont pas encore.
 */
export async function plannedRecipients(c: Pick<Campaign, "id" | "audience">) {
  const a = (c.audience ?? {}) as Audience;
  const [already, fromAudience] = await Promise.all([
    db.campaignRecipient.count({ where: { campaignId: c.id } }),
    hasAudience(a) ? db.contact.count({ where: { ...audienceWhere(a), recipients: { none: { campaignId: c.id } } } }) : 0,
  ]);
  return { already, fromAudience, total: already + fromAudience };
}

/**
 * Ajoute des contacts à une campagne (brouillon, programmée, en cours, en pause ou terminée).
 * Une campagne terminée repart automatiquement pour les nouveaux venus.
 */
export async function addContactsToCampaign(campaignId: string, contactIds: string[], author?: string) {
  const c = await db.campaign.findUniqueOrThrow({ where: { id: campaignId } });
  if (!OPEN_STATUSES.includes(c.status)) return { added: 0, skipped: 0, already: 0 };
  const ids = [...new Set(contactIds)];
  const ok = (await db.contact.findMany({ where: { id: { in: ids }, ...REACHABLE }, select: { id: true } })).map((x) => x.id);
  const existing = new Set((await db.campaignRecipient.findMany({ where: { campaignId, contactId: { in: ok } }, select: { contactId: true } })).map((r) => r.contactId));
  const fresh = ok.filter((id) => !existing.has(id));
  if (fresh.length) {
    await db.campaignRecipient.createMany({ data: fresh.map((contactId) => ({ campaignId, contactId })), skipDuplicates: true });
    if (c.status === "envoyee") await db.campaign.update({ where: { id: campaignId }, data: { status: "envoi", finishedAt: null } });
    if (fresh.length <= 50)
      await db.activity.createMany({ data: fresh.map((contactId) => ({ contactId, type: "campagne", title: `Ajouté à la campagne « ${c.name} »`, author: author ?? null })) });
  }
  return { added: fresh.length, skipped: ids.length - ok.length, already: existing.size };
}
