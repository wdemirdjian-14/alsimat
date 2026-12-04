import { db } from "./db";
import { notifyAdmins } from "./push";

/**
 * Désinscription depuis un e-mail de campagne.
 * - scope « emails » : plus d'e-mails d'information / prospection ;
 * - scope « all » : ne plus être contacté du tout (e-mail et téléphone) — droit d'opposition.
 */
export async function unsubscribeByToken(token: string, opts: { scope?: "emails" | "all"; reason?: string } = {}) {
  const r = await db.campaignRecipient.findUnique({ where: { token }, include: { campaign: true, contact: true } });
  if (!r) return null;
  const all = opts.scope === "all";
  const now = new Date();
  if (r.contact.unsubscribed && (!all || r.contact.doNotContact)) return r.contact;
  const c = await db.contact.update({
    where: { id: r.contactId },
    data: { unsubscribed: true, unsubscribedAt: r.contact.unsubscribedAt ?? now, ...(all ? { doNotContact: true, doNotContactAt: now } : {}) },
  });
  await db.campaignRecipient.update({ where: { id: r.id }, data: { unsubscribedAt: now } });
  const reason = opts.reason?.trim().slice(0, 500);
  await db.activity.create({
    data: {
      contactId: c.id, type: "campagne",
      title: all ? "Ne souhaite plus être contacté" : "Désinscription des e-mails",
      content: `Via la campagne « ${r.campaign.name} »${reason ? `\nRaison : ${reason}` : ""}`,
    },
  });
  if (all)
    await notifyAdmins("campagnes", { title: "🚫 Ne plus contacter", body: `${c.company || c.email} ne souhaite plus être contacté (e-mail ni téléphone).`, url: `/admin/contacts/${c.id}`, tag: `optout-${c.id}` }).catch(() => {});
  return c;
}
