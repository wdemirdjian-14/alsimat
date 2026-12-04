import type { Marketing } from "./settings";

/**
 * Rythme d'envoi des campagnes : plafond horaire, plage d'envoi (heure de Paris)
 * et chauffe progressive (le volume quotidien augmente chaque jour d'envoi jusqu'au plafond).
 */
const TZ = "Europe/Paris";

export function parisParts(d = new Date()) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", weekday: "short", hourCycle: "h23" })
      .formatToParts(d).map((x) => [x.type, x.value]),
  );
  return { y: +p.year, m: +p.month, d: +p.day, h: +p.hour, min: +p.minute, weekday: p.weekday as string, ymd: `${p.year}-${p.month}-${p.day}` };
}

/** Minuit (heure de Paris) du jour de `d`, en Date UTC. */
export function startOfParisDay(d = new Date()) {
  const p = parisParts(d);
  const wallAsUtc = Date.UTC(p.y, p.m - 1, p.d, p.h, p.min);
  const offset = wallAsUtc - Math.floor(d.getTime() / 60000) * 60000;
  return new Date(Date.UTC(p.y, p.m - 1, p.d) - offset);
}

const isWeekend = (weekday: string) => weekday === "Sat" || weekday === "Sun";
const dayOfWeek = (ymd: string) => new Date(`${ymd}T12:00:00Z`).getUTCDay();
const addDays = (ymd: string, n: number) => new Date(Date.parse(`${ymd}T12:00:00Z`) + n * 86400_000).toISOString().slice(0, 10);

/** Jour ouvré d'envoi ? */
export const isSendingDay = (m: Marketing, ymd: string) => !m.weekdaysOnly || ![0, 6].includes(dayOfWeek(ymd));

/** Nombre de jours d'envoi écoulés depuis le début de la chauffe (0 = premier jour). */
export function warmupDay(m: Marketing, ymd: string) {
  if (!m.warmupStartedAt || ymd <= m.warmupStartedAt) return 0;
  let n = 0;
  for (let d = m.warmupStartedAt; d < ymd && n < 400; d = addDays(d, 1)) if (isSendingDay(m, d)) n++;
  return n;
}

/** Plafond du jour donné, chauffe comprise. */
export function capForDay(m: Marketing, day: number) {
  if (!m.warmup) return m.dailyLimit;
  return Math.min(m.dailyLimit, Math.round(Math.max(1, m.warmupStart) * Math.pow(1 + Math.max(0, m.warmupGrowth) / 100, day)));
}

export function dailyCap(m: Marketing, now = new Date()) {
  return capForDay(m, warmupDay(m, parisParts(now).ymd));
}

/** Dans la plage d'envoi (jours et heures, heure de Paris) ? */
export function inSendingWindow(m: Marketing, now = new Date()) {
  const p = parisParts(now);
  if (m.weekdaysOnly && isWeekend(p.weekday)) return false;
  return p.h >= m.sendFrom && p.h < m.sendTo;
}

/** Envois possibles par jour compte tenu du plafond horaire et de la plage horaire. */
const hourlyCeiling = (m: Marketing) => m.perHour * Math.max(1, m.sendTo - m.sendFrom);

/** Calendrier prévisionnel des prochains jours d'envoi. */
export function schedule(m: Marketing, days = 14, from = new Date()) {
  const today = parisParts(from).ymd;
  const out: { ymd: string; cap: number }[] = [];
  for (let d = today; out.length < days; d = addDays(d, 1)) {
    if (!isSendingDay(m, d)) continue;
    const day = m.warmupStartedAt ? warmupDay(m, d) : out.length;
    out.push({ ymd: d, cap: Math.min(capForDay(m, day), hourlyCeiling(m)) });
  }
  return out;
}

/** Nombre de jours d'envoi nécessaires pour `count` e-mails. */
export function estimateDays(m: Marketing, count: number, from = new Date()) {
  if (count <= 0) return 0;
  let left = count, n = 0;
  const today = parisParts(from).ymd;
  for (let d = today; left > 0 && n < 1000; d = addDays(d, 1)) {
    if (!isSendingDay(m, d)) continue;
    const day = m.warmupStartedAt ? warmupDay(m, d) : n;
    left -= Math.min(capForDay(m, day), hourlyCeiling(m));
    n++;
  }
  return n;
}

export const frDay = (ymd: string) =>
  new Date(`${ymd}T12:00:00Z`).toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

/** Prochaine ouverture de la plage d'envoi (null si elle est ouverte maintenant). */
export function nextWindow(m: Marketing, now = new Date()) {
  if (inSendingWindow(m, now)) return null;
  const t = new Date(Math.ceil(now.getTime() / 3600_000) * 3600_000);
  for (let i = 0; i < 24 * 9; i++, t.setTime(t.getTime() + 3600_000)) {
    if (inSendingWindow(m, t)) return t;
  }
  return null;
}

/** Date (AAAA-MM-JJ) à laquelle `count` e-mails restants seront partis, compte tenu de ce qui est déjà parti aujourd'hui. */
export function estimateEnd(m: Marketing, count: number, sentToday = 0, from = new Date()) {
  if (count <= 0) return null;
  let left = count;
  const days = schedule(m, 400, from);
  const today = parisParts(from).ymd;
  for (const d of days) {
    const room = d.ymd === today ? Math.max(0, d.cap - sentToday) : d.cap;
    left -= room;
    if (left <= 0) return d.ymd;
  }
  return null;
}

export const frDateTime = (d: Date) =>
  d.toLocaleString("fr-FR", { timeZone: "Europe/Paris", weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
