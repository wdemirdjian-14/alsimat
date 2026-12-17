import type { Campaign, Prisma } from "@prisma/client";

/**
 * Anti-doublon entre campagnes : chaque campagne appartient à une « famille » de message
 * (elle-même, sa copie, les campagnes créées depuis le même modèle, une relance d'une cible donnée).
 * Un contact qui a déjà reçu — ou va recevoir — un message de la famille n'est pas ajouté une 2e fois.
 */
export const familyKey = (c: Pick<Campaign, "id" | "family">) => c.family ?? c.id;

/** Destinataires (envoyés, ou en attente dans une campagne lancée) des AUTRES campagnes de la même famille. */
export function sameFamilyRecipients(c: Pick<Campaign, "id" | "family"> & { subject?: string }): Prisma.CampaignRecipientWhereInput {
  const key = familyKey(c);
  return {
    // Même famille, ou même objet d'e-mail (couvre aussi les campagnes créées avant la notion de famille).
    campaign: { id: { not: c.id }, OR: [{ family: key }, { id: key, family: null }, ...(c.subject ? [{ subject: c.subject }] : [])] },
    // Déjà envoyé, ou en attente dans une campagne réellement lancée (un brouillon ne « réserve » personne).
    OR: [{ status: "envoye" }, { status: "attente", campaign: { status: { in: ["envoi", "pause", "programmee"] } } }],
  };
}

/** Filtre contacts : exclut ceux qui ont déjà ce message (sauf si la campagne autorise un nouvel envoi). */
export const notAlreadyReceived = (c: Pick<Campaign, "id" | "family" | "allowResend"> & { subject?: string }): Prisma.ContactWhereInput =>
  c.allowResend ? {} : { recipients: { none: sameFamilyRecipients(c) } };
