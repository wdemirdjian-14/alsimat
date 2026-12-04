import "server-only";
import { syncInquiryToContact } from "./crm";
import { db } from "./db";
import { DEFAULT_FLYER, type Flyer } from "./email-template";
import { notifyNewInquiry } from "./inquiry-notify";

export const FLEET = ["1 golfette", "2 à 5", "6 à 15", "Plus de 15"];

/** Destinataire d'une campagne à partir du jeton de son e-mail. */
export const recipientByToken = (token: string) =>
  db.campaignRecipient.findUnique({ where: { token }, include: { contact: true, campaign: true } });

/**
 * « Je suis intéressé » confirmé depuis un e-mail : crée une demande de devis (avec le contact,
 * la campagne et les précisions), met le contact « À contacter » et prévient l'équipe.
 */
export async function registerInterest(token: string, o: { phone?: string; fleet?: string; when?: string; message?: string }) {
  const r = await recipientByToken(token);
  if (!r) return null;
  if (r.interestedAt) return r;
  const f = { ...DEFAULT_FLYER, ...((r.campaign.flyer ?? {}) as Flyer) };
  const topic = r.campaign.layout === "flyer" ? f.interestTopic : r.campaign.name;
  const c = r.contact;
  const phone = o.phone?.trim().slice(0, 30) || c.phone || null;
  const inquiry = await db.inquiry.create({
    data: {
      type: "devis", firstName: c.firstName ?? "", lastName: c.lastName ?? (c.firstName ? "" : c.company ?? ""), company: c.company, email: c.email,
      phone, postalCode: c.postalCode, vehicleRef: topic,
      subject: `Intéressé via l'e-mail « ${r.campaign.subject} »`,
      message: [
        "A cliqué « Je suis intéressé » dans l'e-mail et demande à être rappelé.",
        o.fleet && `Nombre de golfettes : ${o.fleet}`,
        o.when && `Meilleur moment pour rappeler : ${o.when}`,
        o.message?.trim() && `Message : ${o.message.trim().slice(0, 2000)}`,
      ].filter(Boolean).join("\n"),
      source: `E-mailing / ${r.campaign.name}`,
    },
  });
  await syncInquiryToContact(inquiry.id).catch((e) => console.error("[crm] synchronisation impossible", e));
  const now = new Date();
  await db.campaignRecipient.update({ where: { id: r.id }, data: { interestedAt: now, clickedAt: r.clickedAt ?? now, openedAt: r.openedAt ?? now } });
  if (phone && !c.phone) await db.contact.update({ where: { id: c.id }, data: { phone } });
  const fresh = (await db.inquiry.findUnique({ where: { id: inquiry.id } })) ?? inquiry;
  await notifyNewInquiry(fresh, `🔥 Intéressé · ${c.company || [c.firstName, c.lastName].filter(Boolean).join(" ") || c.email}`);
  return r;
}
