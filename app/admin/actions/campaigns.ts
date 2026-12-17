"use server";

import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { addContactsToCampaign } from "@/lib/campaign-ops";
import { materializeRecipients, resetSendState } from "@/lib/campaign-sender";
import { hasAudience, type Audience } from "@/lib/crm";
import { db } from "@/lib/db";
import { campaignEmail } from "@/lib/campaign-email";
import { DEFAULT_FLYER } from "@/lib/email-template";
import { FOLLOW_UPS, followUpContent } from "@/lib/follow-up";
import { familyKey, notAlreadyReceived } from "@/lib/dedupe";

const FLYER_KEYS = Object.keys(DEFAULT_FLYER) as (keyof typeof DEFAULT_FLYER)[];
import { sendRichMail } from "@/lib/mail";
import { getSetting } from "@/lib/settings";
import { str } from "./helpers";

const list = (fd: FormData, k: string) => fd.getAll(k).map(String).filter(Boolean);
const tagList = (v: string | null) => (v ?? "").split(/[,;]/).map((t) => t.trim().toLowerCase()).filter(Boolean);

export async function saveCampaign(id: string | null, fd: FormData) {
  await requireAdmin();
  const name = str(fd, "name"), subject = str(fd, "subject"), body = str(fd, "body") ?? "";
  if (!name || !subject || (!body && str(fd, "layout") !== "flyer")) throw new Error("Nom, objet et message sont obligatoires.");
  const data = {
    name, subject, body, preheader: str(fd, "preheader"), ctaLabel: str(fd, "ctaLabel"), ctaUrl: str(fd, "ctaUrl"), image: str(fd, "image"),
    layout: str(fd, "layout") === "flyer" ? "flyer" : "standard",
    flyer: Object.fromEntries(FLYER_KEYS.map((k) => [k, str(fd, `f_${k}`) ?? ""])),
    audience: {
      lists: list(fd, "lists"), segments: list(fd, "segments"), statuses: list(fd, "statuses"), tags: tagList(str(fd, "tags")), excludeTags: tagList(str(fd, "excludeTags")),
      categories: list(fd, "categories"), regions: list(fd, "regions"),
      departments: (str(fd, "departments") ?? "").split(/[\s,;]+/).filter(Boolean).map((d) => d.toUpperCase().padStart(2, "0")).filter((d) => /^(\d{2,3}|2A|2B)$/.test(d)),
      stars: list(fd, "stars").map(Number).filter((n) => n >= 1 && n <= 5),
    },
  };
  if (id) {
    const c = await db.campaign.findUniqueOrThrow({ where: { id } });
    if (!["brouillon", "pause"].includes(c.status) && c.status !== "programmee") throw new Error("Une campagne envoyée ne peut plus être modifiée.");
  }
  const allowResend = fd.get("allowResend") === "on";
  const modele = str(fd, "modele");
  const saved = id
    ? await db.campaign.update({ where: { id }, data: { ...data, allowResend } })
    : await db.campaign.create({ data: { ...data, allowResend, family: modele ? `modele:${modele}` : null } });
  redirect(`/admin/campagnes/${saved.id}?ok=1`);
}

export async function sendTest(id: string, _prev: string | null, fd: FormData): Promise<string | null> {
  const admin = await requireAdmin();
  const to = str(fd, "testEmail") || admin.email;
  const c = await db.campaign.findUniqueOrThrow({ where: { id } });
  const m = await getSetting("marketing");
  const { html, text, subject } = campaignEmail(c, m);
  try {
    await sendRichMail({ to, subject: `[TEST] ${subject}`, html, text, fromName: m.senderName, replyTo: m.replyTo, marketing: true });
    await db.campaign.update({ where: { id }, data: { testSentAt: new Date(), testSentTo: to } });
    return `ok:${to}`;
  } catch (e) {
    return e instanceof Error ? e.message : "Échec de l'envoi.";
  }
}

export async function launchCampaign(id: string, fd: FormData) {
  await requireAdmin();
  const c = await db.campaign.findUniqueOrThrow({ where: { id } });
  if (!["brouillon", "pause", "programmee"].includes(c.status)) redirect(`/admin/campagnes/${id}`);
  // Garde-fou : jamais d'envoi à « tous les contacts » par erreur.
  if (!hasAudience((c.audience ?? {}) as Audience) && !(await db.campaignRecipient.count({ where: { campaignId: id } })))
    redirect(`/admin/campagnes/${id}?err=audience`);
  const when = str(fd, "scheduledAt");
  // Reprise manuelle : on lève l'éventuelle pause courte après un refus de connexion.
  if (c.status === "pause") await resetSendState();
  if (when) {
    await db.campaign.update({ where: { id }, data: { status: "programmee", scheduledAt: new Date(when), pauseReason: null } });
  } else {
    if (hasAudience((c.audience ?? {}) as Audience)) await materializeRecipients(id);
    await db.campaign.update({ where: { id }, data: { status: "envoi", startedAt: c.startedAt ?? new Date(), scheduledAt: null, pauseReason: null } });
  }
  redirect(`/admin/campagnes/${id}?ok=1`);
}

export async function pauseCampaign(id: string) {
  await requireAdmin();
  await db.campaign.update({ where: { id }, data: { status: "pause" } });
  redirect(`/admin/campagnes/${id}`);
}

export async function duplicateCampaign(id: string) {
  await requireAdmin();
  const c = await db.campaign.findUniqueOrThrow({ where: { id } });
  const copy = await db.campaign.create({
    data: { name: `${c.name} (copie)`, subject: c.subject, preheader: c.preheader, body: c.body, ctaLabel: c.ctaLabel, ctaUrl: c.ctaUrl, image: c.image, layout: c.layout, flyer: c.flyer ?? undefined, audience: c.audience ?? {}, family: familyKey(c) },
  });
  redirect(`/admin/campagnes/${copy.id}`);
}

export async function deleteCampaign(id: string) {
  await requireAdmin();
  await db.campaign.delete({ where: { id } });
  redirect("/admin/campagnes?ok=1");
}

/** Ajoute à la campagne les contacts cochés dans la recherche de la page campagne. */
export async function addToCampaign(id: string, fd: FormData) {
  const admin = await requireAdmin();
  const r = await addContactsToCampaign(id, fd.getAll("ids").map(String), admin.email);
  redirect(`/admin/campagnes/${id}?ajout=${r.added}-${r.already}-${r.skipped}-${r.dup}#ajouter`);
}

/** Depuis une fiche contact : ajoute ce contact à la campagne choisie. */
export async function addContactToCampaign(contactId: string, fd: FormData) {
  const admin = await requireAdmin();
  const campaignId = str(fd, "campaignId");
  if (!campaignId) redirect(`/admin/contacts/${contactId}`);
  const r = await addContactsToCampaign(campaignId, [contactId], admin.email);
  redirect(`/admin/contacts/${contactId}?campagne=${r.added ? "ok" : r.already ? "deja" : r.dup ? "doublon" : "exclu"}#campagnes`);
}

/** Ajoute à une campagne en cours les nouveaux contacts correspondant à son audience (ex. après un import). */
export async function refreshAudience(id: string) {
  await requireAdmin();
  const c = await db.campaign.findUniqueOrThrow({ where: { id } });
  const before = await db.campaignRecipient.count({ where: { campaignId: id } });
  if (hasAudience((c.audience ?? {}) as Audience)) await materializeRecipients(id);
  const added = (await db.campaignRecipient.count({ where: { campaignId: id } })) - before;
  if (added && c.status === "envoyee") await db.campaign.update({ where: { id }, data: { status: "envoi", finishedAt: null } });
  redirect(`/admin/campagnes/${id}?ajout=${added}-0-0#ajouter`);
}

/** Annule un départ programmé : la campagne redevient un brouillon. */
export async function unscheduleCampaign(id: string) {
  await requireAdmin();
  await db.campaign.updateMany({ where: { id, status: "programmee" }, data: { status: "brouillon", scheduledAt: null } });
  redirect(`/admin/campagnes/${id}?ok=1`);
}

/**
 * Relance : nouvelle campagne (brouillon) adressée à une partie des destinataires d'une campagne
 * (ont cliqué, ont ouvert, n'ont pas ouvert…), avec un texte de relance proposé.
 */
export async function createFollowUp(id: string, fd: FormData) {
  await requireAdmin();
  const kind = str(fd, "kind") ?? "";
  const target = FOLLOW_UPS[kind];
  if (!target) redirect(`/admin/campagnes/${id}`);
  const c = await db.campaign.findUniqueOrThrow({ where: { id } });
  // Deux relances de la même cible forment une famille : un contact ne reçoit pas deux fois la même relance.
  const family = `${familyKey(c)}:relance:${kind}`;
  const content = followUpContent(kind, c);
  const rows = await db.campaignRecipient.findMany({
    where: {
      campaignId: id, ...target.where,
      ...(fd.get("excludeInterested") === "on" ? { interestedAt: null } : {}),
      contact: { unsubscribed: false, bounced: false, doNotContact: false, ...notAlreadyReceived({ id: "", family, allowResend: false, subject: content.subject }) },
    },
    select: { contactId: true },
  });
  const n = await db.campaign.count({ where: { parentId: id } });
  const copy = await db.campaign.create({
    data: {
      name: `Relance ${n + 1} – ${c.name} (${target.label.toLowerCase()})`, subject: content.subject, preheader: c.preheader, body: content.body,
      ctaLabel: c.ctaLabel, ctaUrl: c.ctaUrl, image: c.image, layout: c.layout, flyer: c.flyer ?? undefined, audience: {},
      parentId: id, followUp: kind, family,
    },
  });
  if (rows.length) await db.campaignRecipient.createMany({ data: rows.map((r) => ({ campaignId: copy.id, contactId: r.contactId })), skipDuplicates: true });
  redirect(`/admin/campagnes/${copy.id}?relance=${rows.length}`);
}
