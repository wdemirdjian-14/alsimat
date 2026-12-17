import Link from "next/link";
import { notFound } from "next/navigation";
import { Copy, Settings, X } from "lucide-react";
import { DeleteButton, SubmitButton } from "@/components/admin/form-parts";
import { ImageInput } from "@/components/admin/image-input";
import { Badge, Card, Field, Notice, PageTitle, TextArea } from "@/components/admin/ui";
import { audienceWhere, hasAudience, SEGMENTS, STATUSES, type Audience } from "@/lib/crm";
import { categoryLabel } from "@/lib/categories";
import { db } from "@/lib/db";
import { deleteCampaign, duplicateCampaign, saveCampaign, sendTest } from "../../../actions/campaigns";
import { SendingSettings } from "@/components/admin/sending-settings";
import { plannedRecipients } from "@/lib/campaign-ops";
import { AddContacts } from "./add-contacts";
import { FollowUp } from "./follow-up";
import { FOLLOW_UPS } from "@/lib/follow-up";
import { Cockpit } from "./cockpit";
import { CAMPAIGN_TEMPLATES } from "@/lib/campaign-templates";
import { TestSend } from "./test-send";
import { DEFAULT_FLYER, type Flyer } from "@/lib/email-template";
import { getSetting } from "@/lib/settings";
import type { Prisma } from "@prisma/client";

const VIEWS: Record<string, { label: string; where: Prisma.CampaignRecipientWhereInput }> = {
  tous: { label: "Tous", where: {} },
  interesses: { label: "🔥 Intéressés", where: { interestedAt: { not: null } } },
  lus: { label: "Lus", where: { openedAt: { not: null } } },
  cliques: { label: "Ont cliqué", where: { clickedAt: { not: null } } },
  nonlus: { label: "Non lus", where: { status: "envoye", openedAt: null, bouncedAt: null } },
  invalides: { label: "Adresses invalides", where: { bouncedAt: { not: null } } },
  desinscrits: { label: "Désinscrits", where: { unsubscribedAt: { not: null } } },
  attente: { label: "En attente", where: { status: "attente" } },
  echecs: { label: "Autres échecs", where: { status: "echec", bouncedAt: null } },
};

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; modele?: string; err?: string; vue?: string; p?: string; reglages?: string; lancer?: string; q?: string; ajout?: string; relance?: string }> };

const TEMPLATE = `Bonjour {{prenom}},

Je me permets de vous contacter car **{{societe}}** pourrait gagner du temps avec une golfette électrique adaptée à vos déplacements sur site.

## Nos modèles du moment
- **Link 2 Cargo** : 2 places + benne 250 kg, dès 9 300 € HT
- **Street 2 Cargo** : utilitaire homologué route, cabine fermée

Livraison, prise en main et SAV sur site partout en France.

Seriez-vous disponible 10 minutes cette semaine pour en parler ?

Bien cordialement,
L'équipe Alsimat`;

export default async function CampaignPage({ params, searchParams }: Props) {
  const { id } = await params;
  const isNew = id === "nouveau";
  const c = isNew ? null : await db.campaign.findUnique({ where: { id } });
  if (!isNew && !c) notFound();
  const sp = await searchParams;
  const c0 = c;
  const tpl = !c ? CAMPAIGN_TEMPLATES.find((t) => t.key === sp.modele) : undefined;
  const parent = c?.parentId ? await db.campaign.findUnique({ where: { id: c.parentId }, select: { name: true } }) : null;
  const audience = (c?.audience ?? {}) as Audience;
  const layout = c?.layout ?? tpl?.layout ?? "standard";
  const flyer = { ...DEFAULT_FLYER, ...((c?.flyer ?? tpl?.flyer ?? {}) as Flyer) };
  const hasFilter = hasAudience(audience);
  const editable = !c || ["brouillon", "pause", "programmee"].includes(c.status);
  const [cats, regions] = await Promise.all([
    db.contact.groupBy({ by: ["category"], where: { category: { not: null }, unsubscribed: false, bounced: false }, _count: true, orderBy: { _count: { category: "desc" } } }),
    db.contact.groupBy({ by: ["region"], where: { region: { not: null }, unsubscribed: false, bounced: false }, _count: true, orderBy: { region: "asc" } }),
  ]);
  const [reach, tags, stats, lists] = await Promise.all([
    c ? plannedRecipients(c).then((r) => r.total) : hasFilter ? db.contact.count({ where: audienceWhere(audience) }) : 0,
    db.$queryRaw<{ tag: string }[]>`SELECT DISTINCT unnest(tags) AS tag FROM "Contact" ORDER BY 1 LIMIT 60`,
    c ? db.campaignRecipient.groupBy({ by: ["status"], where: { campaignId: c.id }, _count: true }) : [],
    db.contactList.findMany({ orderBy: { name: "asc" }, include: { _count: { select: { members: { where: { contact: { unsubscribed: false, bounced: false } } } } } } }),
  ]);
  const view = VIEWS[sp.vue ?? ""] ? sp.vue! : "tous";
  const pageNo = Math.max(1, Number(sp.p) || 1);
  const [viewCounts, rows, mk] = c
    ? await Promise.all([
        Promise.all(Object.entries(VIEWS).map(async ([k, v]) => [k, await db.campaignRecipient.count({ where: { campaignId: c.id, ...v.where } })] as const)),
        db.campaignRecipient.findMany({
          where: { campaignId: c.id, ...VIEWS[view].where }, include: { contact: { select: { id: true, email: true, firstName: true, lastName: true, company: true, city: true, doNotContact: true } } },
          orderBy: [{ clickedAt: { sort: "desc", nulls: "last" } }, { openedAt: { sort: "desc", nulls: "last" } }, { sentAt: { sort: "desc", nulls: "last" } }], take: 50, skip: (pageNo - 1) * 50,
        }),
        getSetting("marketing"),
      ])
    : [[] as (readonly [string, number])[], [], await getSetting("marketing")];
  const vc = Object.fromEntries(viewCounts) as Record<string, number>;
  const fmt = (d?: Date | null) => (d ? d.toLocaleString("fr-FR", { timeZone: "Europe/Paris", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "");
  const sentCount = stats.find((s) => s.status === "envoye")?._count ?? 0;
  const pending = stats.find((s) => s.status === "attente")?._count ?? 0;

  return (
    <>
      <PageTitle title={c ? c.name : "Nouvelle campagne"} action={
        <div className="flex items-center gap-3">
          {c && <Link href={sp.reglages ? `/admin/campagnes/${c.id}` : `/admin/campagnes/${c.id}?reglages=1#reglages`} title="Paramètres d'envoi" aria-label="Paramètres d'envoi" className={`grid h-10 w-10 place-items-center rounded-full border transition ${sp.reglages ? "border-ink bg-ink text-white" : "border-ink/10 bg-white text-ink hover:border-brand-500 hover:text-brand-600"}`}><Settings className="h-5 w-5" /></Link>}
          <Link href="/admin/campagnes" className="text-sm font-semibold text-brand-600">← Campagnes</Link>
        </div>
      } />
      <Notice ok={sp.ok} />
      {c?.status === "pause" && c.pauseReason && <p className="mb-6 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">⚠️ {c.pauseReason}. <Link href={`/admin/campagnes/${c.id}?reglages=1#reglages`} className="font-semibold underline">Paramètres d'envoi</Link></p>}
      {sp.err === "audience" && <p className="mb-6 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">Choisissez au moins une liste de diffusion (ou une catégorie, une région, un segment…) puis enregistrez avant de lancer : par sécurité, une campagne ne part jamais vers « tous les contacts ».</p>}
      {c && sp.reglages && (
        <div id="reglages" className="mb-6 scroll-mt-24 rounded-3xl border-2 border-ink/80 bg-white p-5">
          <div className="mb-4 flex items-center justify-between gap-3">
            <p className="font-display text-lg font-bold">Paramètres d'envoi des campagnes</p>
            <Link href={`/admin/campagnes/${c.id}`} aria-label="Fermer" className="grid h-9 w-9 place-items-center rounded-full hover:bg-sand"><X className="h-5 w-5" /></Link>
          </div>
          <p className="mb-4 text-sm text-ink/55">Ces réglages s'appliquent à toutes les campagnes (ils protègent la réputation de votre adresse d'envoi).</p>
          <SendingSettings back={`/admin/campagnes/${c.id}`} />
        </div>
      )}
      {c?.parentId && (
        <p className="mb-4 rounded-2xl border border-brand-200 bg-brand-50 px-4 py-3 text-sm text-brand-900">
          ↩︎ Relance de <Link href={`/admin/campagnes/${c.parentId}`} className="font-semibold underline">{parent?.name ?? "la campagne d'origine"}</Link> · cible : <strong>{FOLLOW_UPS[c.followUp ?? ""]?.label.toLowerCase() ?? "—"}</strong>
          {sp.relance !== undefined && <> · <strong>{sp.relance} contact(s)</strong> ajoutés. Relisez l'objet et le texte proposés, faites un envoi test, puis lancez.</>}
        </p>
      )}
      {c && <Cockpit c={c} mk={mk} confirm={!!sp.lancer} />}
      <div className="grid gap-6 lg:grid-cols-5">
        <details open={editable} className="group min-w-0 lg:col-span-3">
          <summary className={editable ? "hidden" : "mb-4 cursor-pointer rounded-2xl border border-ink/10 bg-white px-5 py-4 font-semibold"}>Voir le message et l'audience <span className="text-sm font-normal text-ink/50">(verrouillés pendant l'envoi : dupliquez la campagne pour modifier)</span></summary>
        <form action={saveCampaign.bind(null, c?.id ?? null)} className="space-y-6">
          <fieldset disabled={!editable} className="space-y-6">
            <Card title="Message">
              <div className="grid gap-4">
                <div>
                  <span className="label">Mise en page</span>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {[["flyer", "⚡ Flyer", "Visuel, prix et téléphone en gros, bouton « Je suis intéressé ». Peu de texte."], ["standard", "✉️ Lettre", "Texte mis en forme, avec un bouton."]].map(([v, t, d]) => (
                      <label key={v} className="flex cursor-pointer gap-3 rounded-xl border border-ink/10 p-3 has-[:checked]:border-brand-500 has-[:checked]:bg-brand-50">
                        <input type="radio" name="layout" value={v} defaultChecked={layout === v} className="mt-1 accent-brand-500" />
                        <span><span className="block font-semibold">{t}</span><span className="text-xs text-ink/55">{d}</span></span>
                      </label>
                    ))}
                  </div>
                </div>
                {!c && sp.modele && <input type="hidden" name="modele" value={sp.modele} />}
                <Field label="Nom interne" name="name" defaultValue={c?.name ?? tpl?.name} required placeholder="Prospection campings – mars" />
                <Field label="Objet de l'e-mail" name="subject" defaultValue={c?.subject ?? tpl?.subject} required placeholder="{{prenom}}, une golfette électrique pour votre site ?" hint="Court, personnel, sans MAJUSCULES ni « GRATUIT !!! » (filtres anti-spam)." />
                <Field label="Texte d'aperçu" name="preheader" defaultValue={c?.preheader ?? tpl?.preheader} placeholder="Affiché après l'objet dans la boîte de réception" />
                <TextArea label={layout === "flyer" ? "Texte court (1 à 3 lignes, facultatif)" : "Message"} name="body" defaultValue={c?.body ?? tpl?.body ?? TEMPLATE} rows={layout === "flyer" ? 4 : 16} hint="Champs : {{prenom}} {{nom}} {{societe}} {{ville}} · ## Intertitre · - liste · **gras** · [lien](/vehicules/link-2-cargo)" />
                <details open={layout === "flyer"} className="rounded-2xl border border-[#1f23c9]/30 bg-[#ffe93b]/20 p-4">
                  <summary className="cursor-pointer font-semibold">Contenu du flyer (si mise en page Flyer)</summary>
                  <div className="mt-4 grid gap-4 sm:grid-cols-2">
                    {([
                      ["badge", "Gros badge (case bleu clair)"], ["badgeNote", "Sous le badge"],
                      ["priceLabel", "Au-dessus du prix"], ["price", "Prix (en très gros)"], ["priceNote", "Sous le prix"],
                      ["phone", "Téléphone (en très gros, cliquable)"], ["interestLabel", "Texte du bouton rouge"], ["interestTopic", "Objet de la demande créée"],
                    ] as const).map(([k, label]) => <Field key={k} label={label} name={`f_${k}`} defaultValue={flyer[k]} />)}
                    <TextArea className="sm:col-span-2" label="Mention en petit (astérisque)" name="f_footnote" defaultValue={flyer.footnote} rows={2} />
                  </div>
                  <p className="mt-3 text-xs text-ink/55">Le bouton « {flyer.interestLabel} » ouvre une page où le contact confirme en un clic : une demande de devis est créée et vous êtes prévenu. Le lien du bouton ci-dessous sert au lien « Voir tous les détails sur notre site ».</p>
                </details>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Texte du bouton" name="ctaLabel" defaultValue={c?.ctaLabel ?? tpl?.ctaLabel ?? "Découvrir les modèles"} />
                  <Field label="Lien du bouton" name="ctaUrl" defaultValue={c?.ctaUrl ?? tpl?.ctaUrl ?? "/"} />
                </div>
                <div><span className="label">Image (facultatif)</span><ImageInput name="image" defaultValue={c?.image ? [c.image] : tpl?.image ? [tpl.image] : []} /></div>
              </div>
            </Card>
            <Card title={`Destinataires · ${reach ? `${reach} contact(s) prévu(s)` : "aucun pour l'instant"}`}>
              <p className="mb-4 text-sm text-ink/55">Cochez une ou plusieurs listes ou catégories (obligatoire pour lancer). Les désinscrits et adresses invalides sont toujours exclus. Enregistrez pour recalculer le nombre.</p>
              <div className="mb-5">
                <span className="label">Listes de diffusion</span>
                {lists.length ? (
                  <div className="grid gap-1 sm:grid-cols-2">
                    {lists.map((l) => (
                      <label key={l.id} className="flex items-center gap-2 rounded-xl border border-ink/10 px-3 py-2 text-sm">
                        <input type="checkbox" name="lists" value={l.id} defaultChecked={audience.lists?.includes(l.id)} className="accent-brand-500" />
                        <span className="h-2.5 w-2.5 rounded-full" style={{ background: l.color }} /> <span className="flex-1">{l.name}</span> <span className="text-xs text-ink/50">{l._count.members}</span>
                      </label>
                    ))}
                  </div>
                ) : <p className="text-sm text-ink/55">Aucune liste. <Link href="/admin/contacts/import" className="text-brand-600 underline">Importer un fichier</Link></p>}
              </div>
              {cats.length > 0 && (
                <div className="mb-5">
                  <span className="label">Catégories d'établissements</span>
                  {!c0 && tpl?.categories && <p className="mb-2 text-xs text-brand-700">Pré-cochées selon le modèle : enregistrez pour voir le nombre de destinataires.</p>}
                  <div className="grid gap-1 sm:grid-cols-2">
                    {cats.map((c) => (
                      <label key={c.category} className="flex items-center gap-2 rounded-xl border border-ink/10 px-3 py-2 text-sm">
                        <input type="checkbox" name="categories" value={c.category!} defaultChecked={(c0 ? audience.categories : tpl?.categories)?.includes(c.category!)} className="accent-brand-500" />
                        <span className="flex-1">{categoryLabel(c.category)}</span> <span className="text-xs text-ink/50">{c._count}</span>
                      </label>
                    ))}
                  </div>
                </div>
              )}
              {regions.length > 0 && (
                <details className="mb-5" open={!!audience.regions?.length || !!audience.departments?.length || !!audience.stars?.length}>
                  <summary className="label cursor-pointer">Zone géographique et classement {audience.regions?.length ? `(${audience.regions.length} région·s)` : ""}</summary>
                  <div className="mt-2 grid gap-1 sm:grid-cols-2">
                    {regions.map((r) => (
                      <label key={r.region} className="flex items-center gap-2 text-sm">
                        <input type="checkbox" name="regions" value={r.region!} defaultChecked={audience.regions?.includes(r.region!)} className="accent-brand-500" />
                        <span className="flex-1">{r.region}</span> <span className="text-xs text-ink/50">{r._count}</span>
                      </label>
                    ))}
                  </div>
                  <div className="mt-3 grid gap-4 sm:grid-cols-2">
                    <Field label="Départements (ex. 29, 56, 2A)" name="departments" defaultValue={audience.departments?.join(", ")} />
                    <div>
                      <span className="label">Classement</span>
                      <div className="flex flex-wrap gap-3">{[1, 2, 3, 4, 5].map((n) => <label key={n} className="flex items-center gap-1 text-sm"><input type="checkbox" name="stars" value={n} defaultChecked={audience.stars?.includes(n)} className="accent-brand-500" /> {n}★</label>)}</div>
                    </div>
                  </div>
                </details>
              )}
              <label className="mb-4 flex items-start gap-2 rounded-xl border border-ink/10 p-3 text-sm">
                <input type="checkbox" name="allowResend" defaultChecked={c?.allowResend} className="mt-0.5 h-4 w-4 accent-brand-500" />
                <span><strong>Autoriser un nouvel envoi</strong> aux contacts qui ont déjà reçu ce message via une autre campagne (copie, même modèle, relance identique).<span className="block text-xs text-ink/50">Décoché (recommandé) : les doublons sont écartés automatiquement.</span></span>
              </label>
              <p className="mb-4 text-xs text-ink/50">Les critères se cumulent : par exemple « Campings » + « Bretagne » + « 4★ et 5★ ».</p>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <span className="label">Segments</span>
                  {SEGMENTS.map((s) => <label key={s.key} className="flex items-center gap-2 text-sm"><input type="checkbox" name="segments" value={s.key} defaultChecked={audience.segments?.includes(s.key)} className="accent-brand-500" /> {s.label}</label>)}
                </div>
                <div>
                  <span className="label">Statuts</span>
                  {STATUSES.map((s) => <label key={s.key} className="flex items-center gap-2 text-sm"><input type="checkbox" name="statuses" value={s.key} defaultChecked={audience.statuses?.includes(s.key)} className="accent-brand-500" /> {s.label}</label>)}
                </div>
                <Field label="Avec l'une des étiquettes" name="tags" defaultValue={audience.tags?.join(", ")} hint={tags.length ? `Existantes : ${tags.map((t) => t.tag).join(", ")}` : undefined} />
                <Field label="Sans les étiquettes" name="excludeTags" defaultValue={audience.excludeTags?.join(", ")} />
              </div>
            </Card>
            {editable && <SubmitButton />}
          </fieldset>
        </form>
        </details>

        <div className="order-first space-y-6 lg:order-none lg:col-span-2">
          {c && (
            <>
              <Card title="Envoi test"><TestSend action={sendTest.bind(null, c.id)} /></Card>
              <FollowUp c={c} />
              <AddContacts c={c} q={sp.q} result={sp.ajout} />
              <div className="flex flex-wrap gap-3">
                <form action={duplicateCampaign.bind(null, c.id)}><button className="btn-ghost !py-2.5 text-ink"><Copy className="h-4 w-4" /> Dupliquer</button></form>
                <DeleteButton action={deleteCampaign.bind(null, c.id)} />
              </div>
              <Card title="Aperçu">
                <iframe src={`/admin/campagnes/${c.id}/apercu`} title="Aperçu de l'e-mail" className="h-[26rem] w-full rounded-xl border border-ink/10 bg-white lg:h-[34rem]" />
              </Card>
            </>
          )}
        </div>
      </div>
      {c && sentCount + pending > 0 && (
        <div id="suivi" className="scroll-mt-24"><Card title="Suivi des destinataires" className="mt-6">
          <div className="-mx-1 mb-4 flex gap-2 overflow-x-auto px-1 pb-1 text-sm">
            {Object.entries(VIEWS).map(([k, v]) => (
              <Link key={k} href={`/admin/campagnes/${c.id}?vue=${k}#suivi`} scroll={false}
                className={`shrink-0 rounded-full px-3 py-1.5 font-medium ring-1 ${view === k ? "bg-ink text-white ring-ink" : k === "interesses" && vc[k] ? "bg-brand-50 text-brand-800 ring-brand-300" : (k === "invalides" || k === "desinscrits") && vc[k] ? "bg-red-50 text-red-700 ring-red-200" : "bg-white text-ink/70 ring-ink/10"}`}>
                {v.label} <span className="opacity-60">{vc[k] ?? 0}</span>
              </Link>
            ))}
          </div>
          {rows.length ? (
            <div className="-mx-4 overflow-x-auto sm:mx-0">
              <table className="w-full text-sm">
                <thead className="text-left text-xs text-ink/55 uppercase"><tr><th className="p-2">Destinataire</th><th className="p-2">Statut</th><th className="hidden p-2 sm:table-cell">Envoyé</th><th className="hidden p-2 sm:table-cell">Lu</th><th className="hidden p-2 md:table-cell">Clics</th></tr></thead>
                <tbody className="divide-y divide-ink/5">
                  {rows.map((r) => (
                    <tr key={r.id}>
                      <td className="max-w-[55vw] p-2 sm:max-w-none">
                        <Link href={`/admin/contacts/${r.contact.id}`} className="block truncate font-semibold hover:text-brand-600">{r.contact.company || [r.contact.firstName, r.contact.lastName].filter(Boolean).join(" ") || r.contact.email}</Link>
                        <span className="block truncate text-xs text-ink/50">{r.contact.email}{r.contact.city ? ` · ${r.contact.city}` : ""}</span>
                      </td>
                      <td className="p-2">
                        {r.interestedAt ? <Badge tone="green">🔥 Intéressé</Badge>
                          : r.bouncedAt ? <Badge tone="red">Adresse invalide</Badge>
                          : r.unsubscribedAt ? <Badge tone="red">{r.contact.doNotContact ? "Ne plus contacter" : "Désinscrit"}</Badge>
                          : r.clickedAt ? <Badge tone="green">Cliqué</Badge>
                          : r.openedAt ? <Badge tone="blue">Lu{r.opens > 1 ? ` ${r.opens}×` : ""}</Badge>
                          : r.status === "envoye" ? <Badge>Non lu</Badge>
                          : r.status === "attente" ? <Badge tone="amber">En attente</Badge>
                          : r.status === "ignore" ? <Badge>Ignoré</Badge>
                          : <Badge tone="red">Échec</Badge>}
                        {(r.bouncedAt || r.status === "echec") && r.error && <span className="mt-1 block max-w-xs truncate text-xs text-ink/45" title={r.error}>{r.error}</span>}
                      </td>
                      <td className="hidden p-2 text-xs whitespace-nowrap text-ink/55 sm:table-cell">{fmt(r.sentAt)}</td>
                      <td className="hidden p-2 text-xs whitespace-nowrap text-ink/55 sm:table-cell">{fmt(r.openedAt)}</td>
                      <td className="hidden p-2 text-xs text-ink/55 md:table-cell">{r.clicks || ""}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <p className="text-sm text-ink/55">Aucun destinataire dans cette vue.</p>}
          {(vc[view] ?? 0) > 50 && (
            <div className="mt-4 flex items-center justify-between text-sm">
              {pageNo > 1 ? <Link href={`/admin/campagnes/${c.id}?vue=${view}&p=${pageNo - 1}`} scroll={false} className="font-semibold text-brand-600">← Précédents</Link> : <span />}
              <span className="text-ink/50">{(pageNo - 1) * 50 + 1}–{Math.min(pageNo * 50, vc[view])} sur {vc[view]}</span>
              {pageNo * 50 < vc[view] ? <Link href={`/admin/campagnes/${c.id}?vue=${view}&p=${pageNo + 1}`} scroll={false} className="font-semibold text-brand-600">Suivants →</Link> : <span />}
            </div>
          )}
          <p className="mt-4 text-xs text-ink/50">« Lu » = les images de l'e-mail ont été affichées. Certaines messageries (Apple Mail) les chargent automatiquement, d'autres (Outlook) les bloquent : c'est une bonne tendance, pas une mesure exacte. Les clics, eux, sont fiables.</p>
        </Card></div>
      )}
    </>
  );
}
