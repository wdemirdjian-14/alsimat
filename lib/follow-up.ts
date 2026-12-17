import type { Prisma } from "@prisma/client";

/** Cibles d'une relance, parmi les destinataires d'une campagne déjà envoyée. */
export const FOLLOW_UPS: Record<string, { label: string; hint: string; where: Prisma.CampaignRecipientWhereInput }> = {
  cliques: { label: "Ceux qui ont cliqué", hint: "Les plus intéressés : relance personnelle, proposition de rappel.", where: { clickedAt: { not: null } } },
  ouverts: { label: "Ceux qui ont ouvert", hint: "Ont lu l'e-mail, cliqué ou non.", where: { openedAt: { not: null } } },
  ouverts_sans_clic: { label: "Ont ouvert sans cliquer", hint: "Ont vu l'offre mais n'ont pas réagi : un rappel plus direct.", where: { openedAt: { not: null }, clickedAt: null } },
  non_ouverts: { label: "N'ont pas ouvert", hint: "Même message avec un nouvel objet : c'est souvent la relance la plus rentable.", where: { status: "envoye", openedAt: null, clickedAt: null, bouncedAt: null } },
};

/** Texte d'accroche proposé pour la relance (modifiable avant l'envoi). */
export function followUpContent(kind: string, c: { subject: string; body: string; layout: string }) {
  const intro: Record<string, string> = {
    cliques: "Bonjour {{prenom}},\n\nVous avez consulté notre offre récemment : souhaitez-vous qu'on en parle ? Un clic sur le bouton et nous vous rappelons, sans engagement.",
    ouverts: "Bonjour {{prenom}},\n\nPetit rappel de notre offre : nous restons à votre disposition pour un devis gratuit, adapté à {{societe}}.",
    ouverts_sans_clic: "Bonjour {{prenom}},\n\nAvez-vous eu le temps de regarder notre offre ? Nous pouvons vous rappeler pour en parler en 5 minutes, sans engagement.",
  };
  const subject: Record<string, string> = {
    cliques: `Une question ? ${c.subject}`,
    ouverts: `Rappel : ${c.subject}`,
    ouverts_sans_clic: `Avez-vous vu notre offre ? ${c.subject}`,
    non_ouverts: `${c.subject} (rappel)`,
  };
  const body = kind === "non_ouverts" ? c.body : c.layout === "flyer" ? intro[kind] : `${intro[kind]}\n\n${c.body.replace(/^Bonjour[^\n]*\n+/, "")}`;
  return { subject: subject[kind].slice(0, 180), body };
}
