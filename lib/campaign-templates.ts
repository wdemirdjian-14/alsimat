/**
 * Modèles de campagnes de présentation, prêts à envoyer (à relire et adapter).
 * Champs de fusion : {{prenom}} {{nom}} {{societe}} {{ville}}.
 */
export type CampaignTemplate = {
  key: string; label: string; audience: string; name: string; subject: string; preheader: string; body: string; ctaLabel: string; ctaUrl: string; image: string;
  /** Catégories d'établissements cochées d'office dans les destinataires. */
  categories?: string[]; featured?: boolean;
};

const SIGNATURE = `Bien cordialement,

**L'équipe Alsimat**
Entreprise française · conseil, livraison et SAV partout en France
[alsimat.com](https://alsimat.com)`;

const QUI = `## Qui sommes-nous ?
**Alsimat est une entreprise française, basée en France**, spécialisée dans les golfettes et véhicules électriques professionnels. Nous accompagnons nos clients de A à Z : conseil sur le bon modèle, devis personnalisé, livraison et prise en main, puis **service après-vente directement sur site, partout en France**.`;

const MODELES = `## Nos modèles du moment
- **Link 2 Cargo** : golfette 2 places avec benne de 250 kg, batterie Lithium garantie 5 ans, plus de 100 km d'autonomie, **dès 9 300 € HT**. [Découvrir](/vehicules/link-2-cargo)
- **Street 2 Cargo** : utilitaire électrique **homologué route** (L7e), cabine fermée, benne aluminium, conduite avec le permis B, **14 900 € HT**. [Découvrir](/vehicules/street-2-cargo)
- Et plus de 40 modèles : golfettes 2 à 8 places, tout-terrain, PMR, navettes jusqu'à 29 places. [Voir toutes les gammes](/gammes/golfette-utilitaire)`;

const MENTION_PRIX = `*Prix indicatif pour une batterie 105 Ah / 51,2 V et un chargeur 20 A. Conversion réalisée exclusivement dans nos ateliers. Frais de transport en sus.`;

const LITHIUM_OFFRE = `## Passez du plomb au lithium
- **2 980 € HT** (3 576 € TTC)* : batterie lithium 105 Ah / 51,2 V + chargeur 20 A
- **5 ans de garantie** sur la batterie
- **Plus légère, sans entretien** : fini l'eau distillée et les cosses sulfatées
- **La même pêche du matin au soir**, même dans les côtes
- Conversion réalisée dans **notre atelier de Boismorand (Loiret)**, transport organisé partout en France

[Ma golfette est-elle compatible ? Envoyer une photo](/conversion-lithium#devis)

${MENTION_PRIX}`;

const REFERENCE = `## Alsimat, votre spécialiste golfette en France
- **Vente** : plus de 40 modèles neufs (golfettes 2 à 8 places, utilitaires à benne, homologués route, PMR, navettes jusqu'à 29 places) et des occasions contrôlées par notre atelier. [Voir les gammes](/gammes/golfette-utilitaire)
- **Entretien & SAV** : diagnostic, entretien et réparation **directement sur site**, partout en France. [Le SAV Alsimat](/sav)
- **Conversion lithium** : on modernise les golfettes que vous avez déjà, plutôt que de les remplacer.

Un seul interlocuteur pour toute la vie de vos véhicules : du conseil à l'achat jusqu'à l'entretien.`;

const CONTACT_LITHIUM = `Une question, un devis pour plusieurs véhicules ? Répondez simplement à cet e-mail ou appelez-nous au **06 03 41 13 18**.`;


export const CAMPAIGN_TEMPLATES: CampaignTemplate[] = [
  {
    key: "lithium", featured: true, label: "⚡ Flyer « Elle rame, votre golfette ? » – conversion lithium",
    audience: "Tous les utilisateurs de golfettes : campings, villages vacances, PRL, résidences, hôtels, golfs, entreprises, événementiel",
    categories: ["camping", "village-vacances", "parc-residentiel", "residence-tourisme", "hotel", "golf", "auberge-collective", "entreprise", "evenementiel"],
    name: "Conversion lithium – Elle rame, votre golfette ?", subject: "Elle rame, votre golfette ? Passez au lithium (garantie 5 ans)",
    preheader: "Batterie lithium garantie 5 ans, 2 980 € HT. Alsimat : vente, entretien et conversion de golfettes partout en France.",
    body: `Bonjour {{prenom}},

Une côte un peu raide, une fin de journée chargée… et la golfette qui avance au ralenti. Si la scène vous parle, ce ne sont pas vos équipes qui fatiguent : ce sont souvent **les batteries plomb**.

Bonne nouvelle : pas besoin de changer de véhicule pour retrouver la pêche.

${LITHIUM_OFFRE}

**La saison prochaine se prépare maintenant** : remettez votre flotte d'aplomb… sans plomb. En convertissant cet hiver, vos golfettes sont prêtes pour l'arrivée de vos premiers clients.

${REFERENCE}

${CONTACT_LITHIUM}

${SIGNATURE}`,
    ctaLabel: "Découvrir la conversion lithium", ctaUrl: "/conversion-lithium?utm_content=flyer-lithium", image: "/media/conversion-lithium-golfette-email.jpg",
  },
  {
    key: "lithium-collectivites", featured: true, label: "⚡ Conversion lithium – mairies, santé & enseignement",
    audience: "Mairies, collectivités, EHPAD et hôpitaux, établissements d'enseignement",
    categories: ["collectivite", "sante", "education"],
    name: "Conversion lithium – services techniques", subject: "Vos véhicules électriques de service s'essoufflent ?",
    preheader: "Passez vos golfettes du plomb au lithium : garantie 5 ans, sans entretien. Alsimat, vente et SAV partout en France.",
    body: `Bonjour,

Espaces verts, cimetière, voirie, liaisons entre bâtiments : vos golfettes et petits utilitaires électriques travaillent dur. Avec les années, **les batteries plomb perdent en autonomie et en puissance**, et demandent un entretien régulier.

Plutôt que de remplacer le véhicule, Alsimat le **convertit au lithium**.

${LITHIUM_OFFRE}

Pour plusieurs véhicules, nous établissons un devis global et organisons les rotations pour que vos services ne s'arrêtent pas.

${REFERENCE}

${CONTACT_LITHIUM}

${SIGNATURE}`,
    ctaLabel: "Découvrir la conversion lithium", ctaUrl: "/conversion-lithium?utm_content=lithium-collectivites", image: "/media/conversion-lithium-golfette-email.jpg",
  },
  {
    key: "campings", label: "Campings & hôtellerie de plein air", audience: "Campings, villages vacances, parcs résidentiels",
    name: "Présentation – campings", subject: "{{prenom}}, des golfettes électriques pour {{societe}} ?",
    preheader: "Navettes clients, entretien, logistique : silencieux et sans émission. Entreprise française, SAV sur site.",
    body: `Bonjour {{prenom}},

Accueil des vacanciers, transport des bagages, entretien des allées, livraison du linge ou du pain : à **{{societe}}**, vos équipes parcourent chaque jour des kilomètres.

Nos golfettes électriques les accompagnent **en silence, sans odeur ni émission** — un vrai plus pour le confort de vos clients — avec des versions 2 à 8 places, à banquette réversible ou à benne.

${QUI}

${MODELES}

Coloris et sellerie personnalisables à vos couleurs, batteries Lithium sans entretien : branchez le soir, roulez toute la journée.

Seriez-vous disponible 10 minutes avant la saison pour en parler ? Il vous suffit de répondre à cet e-mail.

${SIGNATURE}`,
    ctaLabel: "Voir les véhicules du moment", ctaUrl: "/?utm_content=campings", image: "/media/golfette-electrique-link-2-cargo-benne-photo-1.webp",
  },
  {
    key: "collectivites", label: "Mairies & collectivités", audience: "Mairies, communautés de communes, services techniques",
    name: "Présentation – collectivités", subject: "Véhicules électriques pour les services techniques de {{ville}}",
    preheader: "Espaces verts, voirie, centre-ville : des utilitaires électriques compacts, homologués route. Entreprise française.",
    body: `Bonjour,

Espaces verts, propreté urbaine, entretien des bâtiments, déplacements en centre-ville : vos services techniques ont besoin de véhicules **compacts, silencieux et sans émission**.

Alsimat propose des utilitaires électriques adaptés aux collectivités, dont des modèles **homologués route** qui circulent sur la voie publique avec un simple permis B.

${QUI}

${MODELES}

Nous pouvons vous transmettre une offre détaillée pour vos services ou organiser un essai sur votre commune.

Il vous suffit de répondre à cet e-mail en indiquant le service concerné.

${SIGNATURE}`,
    ctaLabel: "Découvrir les utilitaires", ctaUrl: "/gammes/utilitaires?utm_content=collectivites", image: "/media/utilitaire-electrique-street-2-cargo-homologue-route-profil.webp",
  },
  {
    key: "hotellerie", label: "Hôtels, domaines & résidences", audience: "Hôtels avec parc, résidences de tourisme, domaines, châteaux",
    name: "Présentation – hôtellerie & domaines", subject: "Une golfette électrique à l'image de {{societe}}",
    preheader: "Navette clients, bagagerie, entretien du parc : élégante, silencieuse, personnalisable. Entreprise française.",
    body: `Bonjour {{prenom}},

Accueillir vos clients au parking, transporter leurs bagages, entretenir le parc : une golfette électrique offre **un service premium, silencieux et respectueux du lieu**.

Carrosserie et sellerie se personnalisent aux couleurs de **{{societe}}**.

${QUI}

${MODELES}

Je vous propose de vous envoyer une sélection de modèles adaptés à votre établissement : répondez simplement à cet e-mail.

${SIGNATURE}`,
    ctaLabel: "Voir nos golfettes", ctaUrl: "/gammes/transport-de-personnes?utm_content=hotellerie", image: "/media/golfette-electrique-link-4-flex.webp",
  },
  {
    key: "entreprises", label: "Industrie, logistique & grands sites", audience: "Sites industriels, entrepôts, golfs, parcs de loisirs, zoos, ports",
    name: "Présentation – grands sites", subject: "Déplacements et transport de matériel sur votre site",
    preheader: "Golfettes utilitaires et véhicules électriques pour vos équipes : 2 places + benne, jusqu'à 100 km d'autonomie.",
    body: `Bonjour {{prenom}},

Sur un grand site, vos équipes perdent un temps précieux à se déplacer et à transporter matériel et outillage.

Nos golfettes utilitaires électriques — **2 places + benne de 250 kg**, jusqu'à 100 km d'autonomie — sont pensées pour ces trajets quotidiens, en intérieur comme en extérieur.

${QUI}

${MODELES}

Souhaitez-vous recevoir une proposition adaptée à {{societe}} ? Répondez simplement à cet e-mail.

${SIGNATURE}`,
    ctaLabel: "Découvrir le Link 2 Cargo", ctaUrl: "/vehicules/link-2-cargo?utm_content=entreprises", image: "/media/golfette-electrique-link-2-cargo-benne-photo-2.webp",
  },
  {
    key: "sante", label: "Santé, EHPAD & PMR", audience: "EHPAD, hôpitaux, centres de rééducation, établissements médico-sociaux",
    name: "Présentation – santé & PMR", subject: "Faciliter les déplacements des résidents et des équipes",
    preheader: "Golfettes médicalisées et accessibles PMR, silencieuses et sans émission. Entreprise française, SAV sur site.",
    body: `Bonjour,

Dans les établissements de santé, chaque déplacement compte : résidents à mobilité réduite, visiteurs, transport de linge ou de repas entre les bâtiments.

Alsimat propose des **golfettes médicalisées et accessibles PMR**, silencieuses et sans émission, ainsi que des navettes pour vos visiteurs.

${QUI}

## Nos solutions
- **Access 4 PMR** et **Link 2 Medical** : accès facilité, transport assis ou allongé
- **Navettes Shuttle** jusqu'à 14 places pour vos visiteurs
- Utilitaires à benne pour la logistique interne

[Voir la gamme Médical & PMR](/gammes/medical-pmr)

Répondez simplement à cet e-mail pour recevoir une documentation adaptée à votre établissement.

${SIGNATURE}`,
    ctaLabel: "Voir la gamme Médical & PMR", ctaUrl: "/gammes/medical-pmr?utm_content=sante", image: "/media/golfette-electrique-access-4-pmr.webp",
  },
];
