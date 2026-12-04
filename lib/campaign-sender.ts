import { audienceWhere, hasAudience, type Audience } from "./crm";
import { db } from "./db";
import { merge, renderEmail, unsubscribeUrl, oneClickUnsubscribeUrl } from "./email-template";
import { sendRichMail } from "./mail";
import { notifyAdmins } from "./push";
import { classifySmtpError, markBounced } from "./bounces";
import { dailyCap, inSendingWindow, parisParts, startOfParisDay } from "./send-rate";
import { getSetting, saveSetting } from "./settings";

/** Prépare la liste des destinataires d'une campagne (à l'instant du lancement). */
export async function materializeRecipients(campaignId: string) {
  const c = await db.campaign.findUniqueOrThrow({ where: { id: campaignId } });
  // Sans audience (contacts ajoutés un par un), on n'ajoute personne : jamais « tous les contacts ».
  if (!hasAudience(c.audience as Audience)) return 0;
  const contacts = await db.contact.findMany({ where: audienceWhere(c.audience as Audience), select: { id: true } });
  await db.campaignRecipient.createMany({ data: contacts.map((x) => ({ campaignId, contactId: x.id })), skipDuplicates: true });
  return contacts.length;
}

/**
 * Appelé chaque minute par le cron du serveur : lance les campagnes programmées,
 * puis envoie un lot d'e-mails en respectant la plage d'envoi, le plafond horaire et le plafond
 * du jour (chauffe progressive). Si le serveur refuse les envois (réputation, débit), la campagne
 * est mise en pause et les administrateurs sont prévenus.
 */
export async function processCampaigns() {
  const now = new Date();
  for (const c of await db.campaign.findMany({ where: { status: "programmee", scheduledAt: { lte: now } } })) {
    await materializeRecipients(c.id);
    await db.campaign.update({ where: { id: c.id }, data: { status: "envoi", startedAt: now } });
  }

  const m = await getSetting("marketing");
  const active = await db.campaign.count({ where: { status: "envoi" } });
  const sentToday = await db.campaignRecipient.count({ where: { sentAt: { gte: startOfParisDay(now) } } });
  const cap = dailyCap(m, now);
  const report = { sent: 0, failed: 0, invalid: 0, skipped: 0, sentToday, capToday: cap, paused: "" };
  if (!active) return report;
  if (!inSendingWindow(m, now)) return { ...report, paused: "hors plage d'envoi" };
  const sentLastHour = await db.campaignRecipient.count({ where: { sentAt: { gte: new Date(now.getTime() - 3600_000) } } });
  // Envoi lissé : au plus perHour/60 par minute (arrondi supérieur), sans dépasser l'heure ni le jour.
  let budget = Math.max(0, Math.min(Math.ceil(m.perHour / 60), m.perHour - sentLastHour, cap - sentToday));
  if (budget > 0 && m.warmup && !m.warmupStartedAt) await saveSetting("marketing", { ...m, warmupStartedAt: parisParts(now).ymd });
  let stop = false;

  for (const c of await db.campaign.findMany({ where: { status: "envoi" }, orderBy: { startedAt: "asc" } })) {
    if (budget <= 0 || stop) break;
    const batch = await db.campaignRecipient.findMany({ where: { campaignId: c.id, status: "attente" }, include: { contact: true }, take: budget });
    if (!batch.length) {
      await db.campaign.update({ where: { id: c.id }, data: { status: "envoyee", finishedAt: now } });
      const n = await db.campaignRecipient.count({ where: { campaignId: c.id, status: "envoye" } });
      await notifyAdmins("campagnes", { title: `📨 Campagne envoyée · ${c.name}`, body: `${n} e-mail(s) envoyés. Suivez les ouvertures et les clics.`, url: `/admin/campagnes/${c.id}`, tag: `campagne-${c.id}` }).catch(() => {});
      continue;
    }
    for (const r of batch) {
      if (stop) break;
      if (r.contact.unsubscribed || r.contact.bounced || r.contact.doNotContact) {
        await db.campaignRecipient.update({ where: { id: r.id }, data: { status: "ignore" } });
        report.skipped++;
        continue;
      }
      const { html, text } = renderEmail({
        subject: c.subject, preheader: c.preheader, body: c.body, image: c.image, ctaLabel: c.ctaLabel, ctaUrl: c.ctaUrl,
        merge: { prenom: r.contact.firstName, nom: r.contact.lastName, societe: r.contact.company, ville: r.contact.city },
        senderName: m.senderName, postalAddress: m.postalAddress, token: r.token, unsubscribe: unsubscribeUrl(r.token),
      });
      try {
        await sendRichMail({ to: r.contact.email, subject: merge(c.subject, { prenom: r.contact.firstName, nom: r.contact.lastName, societe: r.contact.company, ville: r.contact.city }).replace(/^[\s,]+/, "").trim(), html, text, fromName: m.senderName, replyTo: m.replyTo, unsubscribeUrl: oneClickUnsubscribeUrl(r.token), marketing: true, token: r.token });
        await db.campaignRecipient.update({ where: { id: r.id }, data: { status: "envoye", sentAt: new Date() } });
        await db.contact.update({ where: { id: r.contactId }, data: { lastContactAt: new Date() } });
        report.sent++;
      } catch (e) {
        const { verdict, reason } = classifySmtpError(e);
        if (verdict === "invalid") {
          await markBounced(r.contactId, reason, r.id);
          report.invalid++;
        } else if (verdict === "blocked") {
          // Le serveur refuse nos envois : on arrête tout pour protéger la réputation de l'adresse.
          await db.campaign.updateMany({ where: { status: "envoi" }, data: { status: "pause", pauseReason: `Envoi suspendu automatiquement le ${new Date().toLocaleString("fr-FR", { timeZone: "Europe/Paris" })} : le serveur refuse les e-mails (${reason.slice(0, 200)})` } });
          await notifyAdmins("campagnes", { title: `⚠️ Envoi suspendu · ${c.name}`, body: `Le serveur d'envoi refuse les e-mails (${reason.slice(0, 120)}). Réduisez le rythme dans Marketing & SEA avant de reprendre.`, url: `/admin/campagnes/${c.id}`, tag: `campagne-${c.id}-bloque` }).catch(() => {});
          report.paused = reason;
          stop = true;
          break;
        } else if (verdict === "temporary") {
          // Réessayé au prochain passage (l'e-mail reste en attente).
          report.paused = reason;
          stop = true;
          break;
        } else {
          await db.campaignRecipient.update({ where: { id: r.id }, data: { status: "echec", error: reason } });
          report.failed++;
        }
      }
      budget--;
    }
  }
  return report;
}
