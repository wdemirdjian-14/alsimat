import { audienceWhere, hasAudience, type Audience } from "./crm";
import { db } from "./db";
import { campaignEmail } from "./campaign-email";
import { notAlreadyReceived, sameFamilyRecipients } from "./dedupe";
import { oneClickUnsubscribeUrl } from "./email-template";
import { resetTransports, sendRichMail } from "./mail";
import { notifyAdmins } from "./push";
import { classifySmtpError, markBounced } from "./bounces";
import { dailyCap, inSendingWindow, parisParts, startOfParisDay } from "./send-rate";
import { getSetting, saveSetting } from "./settings";

/** Prépare la liste des destinataires d'une campagne (à l'instant du lancement). */
export async function materializeRecipients(campaignId: string) {
  const c = await db.campaign.findUniqueOrThrow({ where: { id: campaignId } });
  // Sans audience (contacts ajoutés un par un), on n'ajoute personne : jamais « tous les contacts ».
  if (!hasAudience(c.audience as Audience)) return 0;
  const contacts = await db.contact.findMany({ where: { ...audienceWhere(c.audience as Audience), ...notAlreadyReceived(c) }, select: { id: true } });
  await db.campaignRecipient.createMany({ data: contacts.map((x) => ({ campaignId, contactId: x.id })), skipDuplicates: true });
  return contacts.length;
}

/**
 * Appelé chaque minute par le cron du serveur : lance les campagnes programmées,
 * puis envoie un lot d'e-mails en respectant la plage d'envoi, le plafond horaire et le plafond
 * du jour (chauffe progressive). Si le serveur refuse les envois (réputation, débit), la campagne
 * est mise en pause et les administrateurs sont prévenus.
 */
// ---------- Refus d'identification du serveur d'envoi : pause courte, puis nouvel essai ----------

const SEND_STATE = "send_state";
export type SendState = { authFailures?: number; cooldownUntil?: string; lastAuthError?: string };
export async function sendState(): Promise<SendState> {
  const row = await db.siteSetting.findUnique({ where: { key: SEND_STATE } });
  try { return row ? JSON.parse(row.value) : {}; } catch { return {}; }
}
export const resetSendState = () => saveSendState({});
const saveSendState = (s: SendState) =>
  db.siteSetting.upsert({ where: { key: SEND_STATE }, update: { value: JSON.stringify(s) }, create: { key: SEND_STATE, value: JSON.stringify(s) } });
/** Pauses successives après un refus d'identification temporaire : 15 min, 30 min, 1 h, puis suspension. */
const AUTH_COOLDOWNS = [15, 30, 60];
const frNow = () => new Date().toLocaleString("fr-FR", { timeZone: "Europe/Paris" });

async function suspendAll(reason: string, push: { title: string; body: string; url: string }) {
  await db.campaign.updateMany({ where: { status: "envoi" }, data: { status: "pause", pauseReason: reason } });
  await notifyAdmins("campagnes", { ...push, tag: "campagnes-suspendues" }).catch(() => {});
}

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
  const st = await sendState();
  if (st.cooldownUntil && Date.parse(st.cooldownUntil) > now.getTime()) return { ...report, paused: `pause courte jusqu'à ${new Date(st.cooldownUntil).toLocaleTimeString("fr-FR", { timeZone: "Europe/Paris", hour: "2-digit", minute: "2-digit" })} (connexion refusée par le serveur mail)` };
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
      // Dernier contrôle anti-doublon : ce contact a peut-être reçu le même message via une autre campagne entre-temps.
      if (!c.allowResend) {
        const dup = await db.campaignRecipient.findFirst({ where: { contactId: r.contactId, ...sameFamilyRecipients(c), status: "envoye" }, select: { campaign: { select: { name: true } } } });
        if (dup) {
          await db.campaignRecipient.update({ where: { id: r.id }, data: { status: "ignore", error: `Doublon : déjà reçu via « ${dup.campaign.name} »` } });
          report.skipped++;
          continue;
        }
      }
      const vars = { prenom: r.contact.firstName, nom: r.contact.lastName, societe: r.contact.company, ville: r.contact.city };
      const { html, text, subject } = campaignEmail(c, m, { token: r.token, vars });
      try {
        await sendRichMail({ to: r.contact.email, subject, html, text, fromName: m.senderName, replyTo: m.replyTo, unsubscribeUrl: oneClickUnsubscribeUrl(r.token), marketing: true, token: r.token });
        await db.campaignRecipient.update({ where: { id: r.id }, data: { status: "envoye", sentAt: new Date() } });
        await db.contact.update({ where: { id: r.contactId }, data: { lastContactAt: new Date() } });
        report.sent++;
        if (st.authFailures) { await saveSendState({}); st.authFailures = 0; }
      } catch (e) {
        const { verdict, reason } = classifySmtpError(e);
        if (verdict === "invalid") {
          await markBounced(r.contactId, reason, r.id);
          report.invalid++;
        } else if (verdict === "auth-temporary") {
          // Le serveur mail refuse momentanément l'identification (trop de connexions) : on attend puis on réessaie, sans rien perdre.
          resetTransports();
          const n = (st.authFailures ?? 0) + 1;
          if (n > AUTH_COOLDOWNS.length) {
            await saveSendState({});
            await suspendAll(
              `Envoi suspendu le ${frNow()} : le serveur mail refuse la connexion depuis plusieurs heures (${reason.slice(0, 160)}). Vérifiez que la boîte d'envoi fonctionne (faites un envoi test) ; si l'envoi test échoue aussi, le mot de passe de la boîte a peut-être changé chez IONOS. Relancez ensuite la campagne`,
              { title: "⚠️ Campagnes suspendues", body: "Le serveur mail refuse la connexion depuis plusieurs heures. Faites un envoi test.", url: `/admin/campagnes/${c.id}` },
            );
          } else {
            const until = new Date(Date.now() + AUTH_COOLDOWNS[n - 1] * 60_000);
            await saveSendState({ authFailures: n, cooldownUntil: until.toISOString(), lastAuthError: reason });
          }
          report.paused = reason;
          stop = true;
          break;
        } else if (verdict === "auth") {
          // Identifiant ou mot de passe refusé : inutile d'insister (risque de blocage de la boîte).
          resetTransports();
          await suspendAll(
            `Envoi suspendu le ${frNow()} : le serveur mail refuse l'identifiant ou le mot de passe de la boîte d'envoi (${reason.slice(0, 160)}). Ce n'est pas lié au volume : vérifiez le mot de passe de la boîte chez IONOS et dans la configuration du serveur, faites un envoi test, puis relancez`,
            { title: "⚠️ Campagnes suspendues", body: "Mot de passe de la boîte d'envoi refusé. Faites un envoi test.", url: `/admin/campagnes/${c.id}` },
          );
          report.paused = reason;
          stop = true;
          break;
        } else if (verdict === "blocked") {
          // Le serveur refuse nos envois (réputation, spam, débit) : on arrête tout pour protéger l'adresse.
          await suspendAll(
            `Envoi suspendu le ${frNow()} : le serveur refuse les e-mails (${reason.slice(0, 200)}). Baissez le nombre d'e-mails par heure dans Paramètres, attendez quelques heures, puis relancez`,
            { title: `⚠️ Envoi suspendu · ${c.name}`, body: `Le serveur d'envoi refuse les e-mails (${reason.slice(0, 120)}). Réduisez le rythme avant de reprendre.`, url: `/admin/campagnes/${c.id}` },
          );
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
