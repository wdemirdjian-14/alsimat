import "server-only";
import { ImapFlow } from "imapflow";
import { db } from "./db";

/**
 * Adresses invalides : détection
 *  1) immédiate, quand le serveur d'envoi refuse le destinataire (classifySmtpError) ;
 *  2) différée, en lisant les avis de non-remise (« Undelivered Mail… ») reçus dans la boîte
 *     d'envoi par IMAP (processBounces, appelé par le cron toutes les 30 minutes).
 */

export type SmtpVerdict = "invalid" | "blocked" | "auth" | "auth-temporary" | "temporary" | "failed";

/** Classe une erreur SMTP : adresse invalide, envoi bloqué (réputation/débit), erreur temporaire… */
export function classifySmtpError(e: unknown): { verdict: SmtpVerdict; reason: string } {
  const err = e as { response?: string; responseCode?: number; message?: string } | null;
  const reason = String(err?.response || err?.message || e).replace(/\s+/g, " ").trim().slice(0, 300);
  const code = err?.responseCode ?? Number(reason.match(/\b([245]\d\d)\b/)?.[1] ?? 0);
  // Identification refusée par NOTRE serveur d'envoi : ni l'adresse, ni la réputation ne sont en cause.
  if ((err as { code?: string } | null)?.code === "EAUTH" || /authentication|auth(?:entication)? failed|invalid login|login failed|username and password|credentials|\b5\.7\.8\b/i.test(reason))
    return { verdict: code >= 400 && code < 500 ? "auth-temporary" : "auth", reason };
  // Réputation, spam, liste noire, débit : le problème vient de l'expéditeur, pas de l'adresse.
  if (/\b(5\.7\.\d+|4\.7\.\d+)\b|spam|blacklist|block|reputation|policy|too many|rate limit|throttl|try again later|quota/i.test(reason) && !/\b5\.1\.\d+\b/.test(reason))
    return { verdict: "blocked", reason };
  if (/\b5\.1\.\d+\b|user unknown|unknown user|does not exist|no such user|mailbox (?:unavailable|not found)|invalid recipient|recipient address rejected|address rejected|no mailbox|unrouteable|domain not found|host not found|NXDOMAIN/i.test(reason))
    return { verdict: "invalid", reason };
  if (code >= 400 && code < 500) return { verdict: "temporary", reason };
  if (/ETIMEDOUT|ECONNRESET|ECONNREFUSED|EAI_AGAIN|socket|connection/i.test(reason)) return { verdict: "temporary", reason };
  return { verdict: "failed", reason };
}

/** Marque une adresse invalide (contact + dernier envoi de campagne) et l'inscrit dans l'historique. */
export async function markBounced(contactId: string, reason: string, recipientId?: string) {
  const now = new Date();
  const c = await db.contact.findUnique({ where: { id: contactId } });
  if (!c) return;
  if (!c.bounced) {
    await db.contact.update({ where: { id: contactId }, data: { bounced: true, bouncedAt: now, bounceReason: reason.slice(0, 300) } });
    await db.activity.create({ data: { contactId, type: "campagne", title: "Adresse e-mail invalide", content: `Le serveur du destinataire a refusé le message :\n${reason.slice(0, 500)}` } });
  }
  const r = recipientId
    ? { id: recipientId }
    : await db.campaignRecipient.findFirst({ where: { contactId, sentAt: { gte: new Date(now.getTime() - 30 * 86400_000) } }, orderBy: { sentAt: "desc" }, select: { id: true } });
  if (r) await db.campaignRecipient.update({ where: { id: r.id }, data: { status: "echec", bouncedAt: now, error: reason.slice(0, 300) } });
}

// ---------- Lecture des avis de non-remise (IMAP) ----------

export function imapConfig() {
  const user = process.env.IMAP_USER || process.env.SMTP_USER;
  const pass = process.env.IMAP_PASSWORD || process.env.SMTP_PASSWORD;
  const host = process.env.IMAP_HOST || (/ionos/i.test(process.env.SMTP_HOST ?? "") ? "imap.ionos.fr" : "");
  if (!user || !pass || !host) return null;
  return { host, port: Number(process.env.IMAP_PORT || 993), user, pass };
}

const STATE_KEY = "bounce_state";
type State = { uidValidity?: string; lastUid?: number; checkedAt?: string; found?: number; error?: string; lastFoundAt?: string };

export async function bounceState(): Promise<State> {
  const row = await db.siteSetting.findUnique({ where: { key: STATE_KEY } });
  try { return row ? JSON.parse(row.value) : {}; } catch { return {}; }
}
const saveState = (s: State) =>
  db.siteSetting.upsert({ where: { key: STATE_KEY }, update: { value: JSON.stringify(s) }, create: { key: STATE_KEY, value: JSON.stringify(s) } });

const BOUNCE_FROM = /mailer-daemon|postmaster|mail delivery|maildelivery|bounce/i;
const BOUNCE_SUBJECT = /undeliver|undelivered|delivery (?:status|failure|has failed|failed|notification)|returned mail|failure notice|non remis|non distribu|échec de (?:la )?remise|remise impossible|mail delivery failed|unzustellbar|could not be delivered|rejected/i;

/** Décode grossièrement un message brut : quoted-printable et parties base64 en texte. */
function decodeRaw(raw: string) {
  let text = raw.replace(/=\r?\n/g, "").replace(/=([0-9A-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
  for (const m of raw.matchAll(/Content-Transfer-Encoding:\s*base64[^\n]*\r?\n(?:[^\r\n]+\r?\n)*\r?\n([A-Za-z0-9+/=\r\n]+)/gi)) {
    try { text += "\n" + Buffer.from(m[1].replace(/\s+/g, ""), "base64").toString("utf8"); } catch {}
  }
  return text;
}

/** Extrait les destinataires en échec définitif d'un avis de non-remise. */
export function parseBounce(raw: string, ownAddresses: string[] = []) {
  const text = decodeRaw(raw);
  const statuses = [...text.matchAll(/^Status:\s*([245])\.(\d{1,3})\.(\d{1,3})/gim)].map((m) => `${m[1]}.${m[2]}.${m[3]}`);
  const diag = text.match(/^Diagnostic-Code:\s*(?:smtp;\s*)?(.+(?:\r?\n[ \t].+)*)/im)?.[1]?.replace(/\s+/g, " ").trim();
  const finals = [...text.matchAll(/^(?:Final|Original)-Recipient:\s*rfc822;\s*<?([^\s<>;]+@[^\s<>;]+?)>?\s*$/gim)].map((m) => m[1].toLowerCase());
  const token = text.match(/^X-Alsimat-Token:\s*(\S+)/im)?.[1];
  const permanent = statuses.length ? statuses.some((s) => s.startsWith("5")) && !statuses.every((s) => s.startsWith("5.7")) : /\b5\.1\.\d{1,2}\b|user unknown|does not exist|no such user|mailbox (?:unavailable|not found)|invalid recipient|address rejected|address not found|n'existe pas|introuvable|inconnu/i.test(text);
  let emails = finals;
  if (!emails.length) {
    const own = new Set(ownAddresses.map((a) => a.toLowerCase()));
    emails = [...new Set((text.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g) ?? []).map((e) => e.toLowerCase()))]
      .filter((e) => !own.has(e) && !BOUNCE_FROM.test(e) && !/alsimat\./.test(e));
  }
  const reason = diag || (statuses[0] ? `Statut ${statuses[0]}` : text.match(/\b5\d\d[ -]5\.\d\.\d[^\r\n]{0,160}/)?.[0]?.trim() || "Message non distribuable");
  return { emails: [...new Set(emails)], permanent, reason, token };
}

/** Lit les nouveaux messages de la boîte d'envoi et marque les adresses en échec définitif. */
export async function processBounces(opts: { force?: boolean } = {}) {
  const cfg = imapConfig();
  if (!cfg) return { skipped: "IMAP non configuré" };
  const state = await bounceState();
  if (!opts.force && state.checkedAt && Date.now() - Date.parse(state.checkedAt) < 30 * 60_000) return { skipped: "trop tôt" };
  const client = new ImapFlow({ host: cfg.host, port: cfg.port, secure: cfg.port === 993, auth: { user: cfg.user, pass: cfg.pass }, logger: false, socketTimeout: 30_000 });
  let found = 0, checked = 0;
  try {
    await client.connect();
    const lock = await client.getMailboxLock("INBOX");
    try {
      const box = client.mailbox && typeof client.mailbox === "object" ? client.mailbox : null;
      const validity = String(box?.uidValidity ?? "");
      const fresh = !state.lastUid || state.uidValidity !== validity;
      const uids = fresh
        ? ((await client.search({ since: new Date(Date.now() - 14 * 86400_000) }, { uid: true })) || [])
        : ((await client.search({ uid: `${state.lastUid! + 1}:*` }, { uid: true })) || []).filter((u) => u > state.lastUid!);
      let lastUid = state.lastUid ?? 0;
      const candidates: number[] = [];
      if (uids.length) {
        for await (const msg of client.fetch(uids.slice(-500), { uid: true, envelope: true }, { uid: true })) {
          lastUid = Math.max(lastUid, msg.uid);
          const from = msg.envelope?.from?.map((f) => `${f.name ?? ""} ${f.address ?? ""}`).join(" ") ?? "";
          if (BOUNCE_FROM.test(from) || BOUNCE_SUBJECT.test(msg.envelope?.subject ?? "")) candidates.push(msg.uid);
        }
      }
      for (const uid of candidates.slice(0, 200)) {
        const msg = await client.fetchOne(String(uid), { source: { maxLength: 400_000 } }, { uid: true });
        if (!msg || !msg.source) continue;
        checked++;
        const b = parseBounce(msg.source.toString("utf8"), [cfg.user]);
        if (!b.permanent) continue;
        if (b.token) {
          const r = await db.campaignRecipient.findUnique({ where: { token: b.token }, select: { id: true, contactId: true } });
          if (r) { await markBounced(r.contactId, b.reason, r.id); found++; continue; }
        }
        if (!b.emails.length) continue;
        for (const c of await db.contact.findMany({ where: { email: { in: b.emails } }, select: { id: true } })) {
          await markBounced(c.id, b.reason);
          found++;
        }
      }
      await saveState({ uidValidity: validity, lastUid, checkedAt: new Date().toISOString(), found: (state.found ?? 0) + found, ...(found ? { lastFoundAt: new Date().toISOString() } : { lastFoundAt: state.lastFoundAt }) });
    } finally {
      lock.release();
    }
    await client.logout();
    return { checked, found };
  } catch (e) {
    const error = e instanceof Error ? e.message : String(e);
    await saveState({ ...state, checkedAt: new Date().toISOString(), error });
    client.close();
    return { error };
  }
}
