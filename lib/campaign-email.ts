import type { Campaign } from "@prisma/client";
import { merge, renderEmail, unsubscribeUrl, type Flyer, type Merge } from "./email-template";
import type { Marketing } from "./settings";

export const SAMPLE_MERGE: Merge = { prenom: "Jean", nom: "Dupont", societe: "Camping des Pins", ville: "Orléans" };

/** E-mail d'une campagne pour un destinataire (ou un exemple pour l'aperçu et l'envoi test). */
export function campaignEmail(c: Campaign, m: Marketing, r?: { token: string; vars: Merge }) {
  const vars = r?.vars ?? SAMPLE_MERGE;
  const { html, text } = renderEmail({
    subject: c.subject, preheader: c.preheader, body: c.body, image: c.image, ctaLabel: c.ctaLabel, ctaUrl: c.ctaUrl,
    layout: c.layout, flyer: (c.flyer ?? null) as Flyer | null,
    interestUrl: `/interet/${r?.token ?? `apercu-${c.id}`}`,
    merge: vars, senderName: m.senderName, postalAddress: m.postalAddress,
    token: r?.token, unsubscribe: r ? unsubscribeUrl(r.token) : "#",
  });
  return { html, text, subject: merge(c.subject, vars).replace(/^[\s,]+/, "").trim() };
}
