import { createHmac } from "node:crypto";
import { SITE_URL } from "./site";

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

export type Merge = { prenom?: string | null; nom?: string | null; societe?: string | null; ville?: string | null };

/** Champs de fusion : {{prenom}}, {{nom}}, {{societe}}, {{ville}} (avec repli « Bonjour, »). */
export function merge(text: string, m: Merge) {
  return text
    .replace(/\{\{\s*prenom\s*\}\}/gi, m.prenom || "")
    .replace(/\{\{\s*nom\s*\}\}/gi, m.nom || "")
    .replace(/\{\{\s*societe\s*\}\}/gi, m.societe || "votre établissement")
    .replace(/\{\{\s*ville\s*\}\}/gi, m.ville || "votre ville")
    .replace(/Bonjour\s+,/g, "Bonjour,");
}

const signKey = () => process.env.AUTH_SECRET || "dev";
export const signUrl = (token: string, url: string) => createHmac("sha256", signKey()).update(`${token}|${url}`).digest("hex").slice(0, 24);
export const trackedLink = (token: string, url: string) =>
  `${SITE_URL}/api/m/c/${token}?u=${encodeURIComponent(url)}&s=${signUrl(token, url)}`;
export const unsubscribeUrl = (token: string) => `${SITE_URL}/desinscription/${token}`;
/** Désinscription « en un clic » (RFC 8058) appelée directement par Gmail, Outlook… */
export const oneClickUnsubscribeUrl = (token: string) => `${SITE_URL}/api/m/u/${token}`;

/** Mise en forme légère : ## titres, - listes, **gras**, [liens](url), paragraphes. */
function bodyToHtml(body: string, link: (u: string) => string, color = "#2a6d57", headColor = "#0d2420") {
  const inline = (s: string) =>
    esc(s)
      .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
      .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, t, u) => `<a href="${esc(link(u.startsWith("/") ? SITE_URL + u : u))}" style="color:${color};font-weight:600">${t}</a>`);
  // Chaque ligne « ## » est un intertitre ; les lignes « - » consécutives forment une liste ;
  // le reste forme des paragraphes (une ligne vide = nouveau paragraphe).
  const out: string[] = [];
  let para: string[] = [], list: string[] = [];
  const flush = () => {
    if (para.length) out.push(`<p style="margin:0 0 16px">${para.map(inline).join("<br>")}</p>`);
    if (list.length) out.push(`<ul style="margin:0 0 16px;padding-left:20px">${list.map((l) => `<li style="margin:4px 0">${inline(l)}</li>`).join("")}</ul>`);
    para = []; list = [];
  };
  for (const raw of body.replace(/\r/g, "").split("\n")) {
    const l = raw.trim();
    if (!l) { flush(); continue; }
    if (l.startsWith("## ")) { flush(); out.push(`<h2 style="margin:28px 0 10px;font-size:20px;line-height:1.3;color:${headColor}">${inline(l.slice(3))}</h2>`); continue; }
    if (/^[-*] /.test(l)) { if (para.length) { const p = para; para = []; out.push(`<p style="margin:0 0 16px">${p.map(inline).join("<br>")}</p>`); } list.push(l.slice(2)); continue; }
    if (list.length) flush();
    para.push(l);
  }
  flush();
  return out.join("");
}

export function renderEmail(o: {
  subject: string;
  preheader?: string | null;
  body: string;
  image?: string | null;
  ctaLabel?: string | null;
  ctaUrl?: string | null;
  merge: Merge;
  senderName: string;
  postalAddress?: string;
  token?: string;
  unsubscribe?: string;
  layout?: string | null;
  flyer?: Flyer | null;
  /** Lien « Je suis intéressé » (page de confirmation en un clic). */
  interestUrl?: string;
}) {
  if (o.layout === "flyer") return renderFlyer(o);
  const link = (u: string) => (o.token ? trackedLink(o.token, u) : u);
  const body = merge(o.body, o.merge);
  const img = o.image ? (o.image.startsWith("/") ? SITE_URL + o.image : o.image) : null;
  const cta = o.ctaUrl ? (o.ctaUrl.startsWith("/") ? SITE_URL + o.ctaUrl : o.ctaUrl) : null;
  const html = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(o.subject)}</title></head>
<body style="margin:0;background:#f5f3ee;font-family:Arial,Helvetica,sans-serif;color:#3f5550;font-size:15px;line-height:1.6">
<span style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(o.preheader ?? "")}</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f5f3ee"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#ffffff;border-radius:18px;overflow:hidden">
<tr><td style="background:#0d2420;padding:22px 28px"><a href="${esc(link(SITE_URL))}"><img src="${SITE_URL}/logo-alsimat-blanc.png" alt="Alsimat" height="40" style="height:40px;width:auto;border:0"></a></td></tr>
${img ? `<tr><td><a href="${esc(link(cta ?? SITE_URL))}"><img src="${esc(img)}" alt="" width="600" style="display:block;width:100%;height:auto"></a></td></tr>` : ""}
<tr><td style="padding:30px 28px 10px">${bodyToHtml(body, link)}</td></tr>
${cta && o.ctaLabel ? `<tr><td style="padding:4px 28px 30px"><a href="${esc(link(cta))}" style="display:inline-block;background:#46a584;color:#ffffff;text-decoration:none;font-weight:bold;padding:14px 26px;border-radius:999px">${esc(o.ctaLabel)}</a></td></tr>` : ""}
<tr><td style="padding:20px 28px;background:#f5f3ee;font-size:12px;color:#7a8a86">
${esc(o.senderName)} · golfettes et véhicules électriques · <a href="${esc(link(SITE_URL))}" style="color:#2a6d57">alsimat.com</a>${o.postalAddress ? `<br>${esc(o.postalAddress)}` : ""}
${o.unsubscribe ? `<br><br>Vous recevez cet e-mail en tant que professionnel susceptible d'être intéressé par nos véhicules. <br><a href="${esc(o.unsubscribe)}" style="color:#2a6d57;font-weight:bold">Se désinscrire</a> · <a href="${esc(o.unsubscribe)}" style="color:#7a8a86">Ne plus être contacté</a>` : ""}
</td></tr></table></td></tr></table>
${o.token ? `<img src="${SITE_URL}/api/m/o/${o.token}" width="1" height="1" alt="" style="display:block">` : ""}
</body></html>`;
  const text = [
    body.replace(/\*\*/g, "").replace(/\[([^\]]+)\]\(([^)]+)\)/g, "$1 ($2)").replace(/^## /gm, ""),
    cta && o.ctaLabel ? `${o.ctaLabel} : ${cta}` : "",
    `--\n${o.senderName} – ${SITE_URL}${o.postalAddress ? `\n${o.postalAddress}` : ""}`,
    o.unsubscribe ? `Se désinscrire ou ne plus être contacté : ${o.unsubscribe}` : "",
  ].filter(Boolean).join("\n\n");
  return { html, text };
}

// ---------- Mise en page « flyer » ----------

export type Flyer = {
  badge?: string; badgeNote?: string; priceLabel?: string; price?: string; priceNote?: string;
  phone?: string; footnote?: string; interestLabel?: string; interestTopic?: string;
};

export const DEFAULT_FLYER: Required<Flyer> = {
  badge: "5 ANS*", badgeNote: "de garantie sur la batterie", priceLabel: "Conversion lithium", price: "2 980 € HT*", priceNote: "3 576 € TTC",
  phone: "06 03 41 13 18", footnote: "* Prix indicatif pour une batterie 105 Ah / 51,2 V – chargeur 20 A. Conversion réalisée exclusivement dans nos ateliers. Frais de transport en sus.",
  interestLabel: "Je suis intéressé", interestTopic: "Conversion lithium (plomb → lithium)",
};

const Y = "#ffe93b", BLUE = "#1f23c9", NAVY = "#16184d", CYAN = "#7ef0ff", RED = "#d0021b";
const telOf = (p: string) => "tel:" + p.replace(/[^\d+]/g, "").replace(/^0/, "+33");

/** E-mail court et visuel, à l'image du flyer : prix et téléphone en gros, un bouton « Je suis intéressé ». */
function renderFlyer(o: Parameters<typeof renderEmail>[0]) {
  const f = { ...DEFAULT_FLYER, ...Object.fromEntries(Object.entries(o.flyer ?? {}).filter(([, v]) => v)) } as Required<Flyer>;
  const link = (u: string) => (o.token ? trackedLink(o.token, u) : u);
  const abs = (u: string) => (u.startsWith("/") ? SITE_URL + u : u);
  const body = merge(o.body, o.merge);
  const img = o.image ? abs(o.image) : null;
  const page = abs(o.ctaUrl || "/");
  const interest = o.interestUrl ? abs(o.interestUrl) : page;
  const font = "Arial,Helvetica,sans-serif";
  const html = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="color-scheme" content="light"><title>${esc(o.subject)}</title>
<style>@media (max-width:560px){.col{display:block!important;width:100%!important}.big{font-size:40px!important}.tel{font-size:34px!important}.pad{padding-left:16px!important;padding-right:16px!important}}</style></head>
<body style="margin:0;background:#eeeadf;font-family:${font};color:${NAVY}">
<span style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(o.preheader ?? "")}</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eeeadf"><tr><td align="center" style="padding:20px 8px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:${Y};border-radius:18px;overflow:hidden">
<tr><td style="background:${BLUE};padding:16px 24px" class="pad">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
  <td><a href="${esc(link(SITE_URL))}"><img src="${SITE_URL}/logo-alsimat-blanc.png" alt="Alsimat" height="34" style="height:34px;width:auto;border:0;display:block"></a></td>
  <td align="right"><a href="${esc(link(page))}" style="color:#ffffff;font-weight:bold;font-size:16px;text-decoration:none">www.alsimat.com</a></td>
  </tr></table>
</td></tr>
${img ? `<tr><td><a href="${esc(link(page))}"><img src="${esc(img)}" alt="Elle rame, votre golfette ? Passez du plomb au lithium." width="600" style="display:block;width:100%;height:auto;border:0"></a></td></tr>` : ""}
${body.trim() ? `<tr><td class="pad" style="padding:6px 28px 4px;font-size:17px;line-height:1.5;color:${NAVY}">${bodyToHtml(body, link, BLUE, BLUE)}</td></tr>` : ""}
<tr><td class="pad" style="padding:8px 20px 6px">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${BLUE};border-radius:22px"><tr><td style="padding:10px">
    <!--[if mso]><table role="presentation" width="100%"><tr><td width="50%" valign="top"><![endif]-->
    <div class="col" style="display:inline-block;width:49%;min-width:240px;vertical-align:top">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td style="background:${CYAN};border-radius:16px;padding:18px 20px;color:${BLUE}">
        <div class="big" style="font-family:${font};font-size:50px;line-height:1;font-weight:900">${esc(f.badge)}</div>
        <div style="font-family:${font};font-size:15px;font-weight:bold;text-transform:uppercase;margin-top:6px">${esc(f.badgeNote)}</div>
      </td></tr></table>
    </div>
    <!--[if mso]></td><td width="50%" valign="top"><![endif]-->
    <div class="col" style="display:inline-block;width:49%;min-width:240px;vertical-align:top">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td style="padding:16px 18px;color:#ffffff">
        <div style="font-family:${font};font-size:14px;font-weight:bold;text-transform:uppercase;letter-spacing:.5px">${esc(f.priceLabel)}</div>
        <div class="big" style="font-family:${font};font-size:38px;line-height:1.05;font-weight:900;margin-top:4px;white-space:nowrap">${esc(f.price)}</div>
        <div style="font-family:${font};font-size:17px;font-weight:bold;margin-top:2px">${esc(f.priceNote)}</div>
      </td></tr></table>
    </div>
    <!--[if mso]></td></tr></table><![endif]-->
  </td></tr></table>
</td></tr>
<tr><td align="center" class="pad" style="padding:22px 20px 8px">
  <a href="${esc(link(interest))}" style="display:inline-block;background:${RED};color:#ffffff;text-decoration:none;font-family:${font};font-weight:900;font-size:22px;padding:18px 34px;border-radius:999px">👉 ${esc(f.interestLabel)}</a>
  <div style="font-family:${font};font-size:14px;color:${NAVY};margin-top:8px">Un clic : nous vous rappelons avec un devis.</div>
</td></tr>
<tr><td align="center" class="pad" style="padding:14px 20px 4px">
  <div style="font-family:${font};font-size:15px;font-weight:bold;color:${NAVY}">ou appelez-nous directement</div>
  <a href="${telOf(f.phone)}" class="tel" style="display:block;font-family:${font};font-size:46px;line-height:1.15;font-weight:900;color:${RED};text-decoration:none">${esc(f.phone)}</a>
  <a href="mailto:contact@alsimat.com" style="font-family:${font};font-size:20px;font-weight:bold;color:${RED};text-decoration:none">contact@alsimat.com</a>
</td></tr>
<tr><td align="center" class="pad" style="padding:16px 20px 22px">
  <a href="${esc(link(page))}" style="font-family:${font};font-size:16px;font-weight:bold;color:${BLUE}">Voir tous les détails sur notre site →</a>
</td></tr>
<tr><td class="pad" style="padding:0 24px 18px;font-family:${font};font-size:11px;line-height:1.5;color:${NAVY}">${esc(f.footnote)}</td></tr>
<tr><td class="pad" style="padding:16px 24px;background:#ffffff;font-family:${font};font-size:12px;line-height:1.6;color:#6b6f80">
${esc(o.senderName)} · vente, entretien et conversion de golfettes partout en France${o.postalAddress ? `<br>${esc(o.postalAddress)}` : ""}
${o.unsubscribe ? `<br>Vous recevez cet e-mail en tant que professionnel susceptible d'être intéressé par nos services.<br><a href="${esc(o.unsubscribe)}" style="color:${BLUE};font-weight:bold">Se désinscrire</a> · <a href="${esc(o.unsubscribe)}" style="color:#6b6f80">Ne plus être contacté</a>` : ""}
</td></tr></table></td></tr></table>
${o.token ? `<img src="${SITE_URL}/api/m/o/${o.token}" width="1" height="1" alt="" style="display:block">` : ""}
</body></html>`;
  const text = [
    body.replace(/\*\*/g, "").replace(/\[([^\]]+)\]\(([^)]+)\)/g, "$1 ($2)").replace(/^## /gm, ""),
    `${f.badge} ${f.badgeNote}\n${f.priceLabel} : ${f.price} (${f.priceNote})`,
    `${f.interestLabel} : ${interest}`,
    `Appelez-nous : ${f.phone} · contact@alsimat.com`,
    `Détails : ${page}`,
    f.footnote,
    `--\n${o.senderName} – ${SITE_URL}${o.postalAddress ? `\n${o.postalAddress}` : ""}`,
    o.unsubscribe ? `Se désinscrire ou ne plus être contacté : ${o.unsubscribe}` : "",
  ].filter(Boolean).join("\n\n");
  return { html, text };
}
