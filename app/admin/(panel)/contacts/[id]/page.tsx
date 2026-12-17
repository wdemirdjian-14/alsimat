import Link from "next/link";
import { notFound } from "next/navigation";
import { Mail, Phone } from "lucide-react";
import { MailComposer, NoteComposer } from "@/components/admin/composers";
import { Timeline } from "@/components/admin/timeline";
import { DeleteButton, SubmitButton } from "@/components/admin/form-parts";
import { Badge, Card, Field, Notice, PageTitle, Select, TextArea, Toggle } from "@/components/admin/ui";
import { CONSENTS, SEGMENTS, STATUS, STATUSES } from "@/lib/crm";
import { db } from "@/lib/db";
import { addActivity, deleteContact, saveContact, sendContactEmail, setContactLists } from "../../../actions/crm";
import { addContactToCampaign } from "../../../actions/campaigns";
import { CAMPAIGN_STATUS } from "@/lib/campaign-labels";
import { OPEN_STATUSES } from "@/lib/campaign-ops";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; campagne?: string }> };


export default async function ContactPage({ params, searchParams }: Props) {
  const { id } = await params;
  const isNew = id === "nouveau";
  const c = isNew
    ? null
    : await db.contact.findUnique({
        where: { id },
        include: {
          activities: { orderBy: { createdAt: "desc" }, take: 100 },
          lists: true,
          inquiries: { orderBy: { createdAt: "desc" } },
          recipients: { include: { campaign: true }, orderBy: { sentAt: "desc" }, take: 20 },
        },
      });
  if (!isNew && !c) notFound();
  const [allLists, openCampaigns] = await Promise.all([
    db.contactList.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
    db.campaign.findMany({ where: { status: { in: OPEN_STATUSES } }, orderBy: { createdAt: "desc" }, take: 30, select: { id: true, name: true, status: true } }),
  ]);
  const sp = await searchParams;
  const name = c ? [c.firstName, c.lastName].filter(Boolean).join(" ") || c.email : "Nouveau contact";

  return (
    <>
      <PageTitle title={name} subtitle={c ? `${c.company ?? ""}${c.company ? " · " : ""}${c.email}` : undefined}
        action={<Link href="/admin/contacts" className="text-sm font-semibold text-brand-600">← Contacts</Link>} />
      <Notice ok={sp.ok} />
      {c && (
        <div className="mb-6 flex flex-wrap items-center gap-2">
          <Badge tone={STATUS[c.status]?.tone}>{STATUS[c.status]?.label ?? c.status}</Badge>
          <Badge>{SEGMENTS.find((s) => s.key === c.segment)?.label ?? c.segment}</Badge>
          {c.doNotContact ? <Badge tone="red">🚫 Ne plus contacter</Badge> : c.unsubscribed && <Badge tone="red">Désinscrit des e-mails</Badge>}
          {c.bounced && <Badge tone="red">Adresse invalide</Badge>}
          {c.tags.map((t) => <Badge key={t} tone="blue">{t}</Badge>)}
          {c.phone && !c.doNotContact && <a href={`tel:${c.phone}`} className="btn-ghost ml-auto !py-2 text-ink"><Phone className="h-4 w-4" /> {c.phone}</a>}
          <a href={`mailto:${c.email}`} className="btn-ghost !py-2 text-ink"><Mail className="h-4 w-4" /> E-mail</a>
        </div>
      )}
      {c?.doNotContact && (
        <p className="mb-6 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          🚫 <strong>Ne plus contacter</strong> : ce contact l'a demandé{c.doNotContactAt ? ` le ${c.doNotContactAt.toLocaleDateString("fr-FR")}` : ""}. Ne l'appelez pas et ne lui écrivez pas, sauf pour répondre à une demande qu'il vous enverrait.
        </p>
      )}
      <div className="grid gap-6 lg:grid-cols-5">
        <form action={saveContact.bind(null, c?.id ?? null)} className="min-w-0 space-y-6 lg:col-span-3">
          <Card title="Coordonnées">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Prénom" name="firstName" defaultValue={c?.firstName} />
              <Field label="Nom" name="lastName" defaultValue={c?.lastName} />
              <Field label="E-mail" name="email" type="email" defaultValue={c?.email} required />
              <Field label="Téléphone" name="phone" defaultValue={c?.phone} />
              <Field label="Société / établissement" name="company" defaultValue={c?.company} />
              <Field label="Fonction" name="jobTitle" defaultValue={c?.jobTitle} />
              <Field label="Code postal" name="postalCode" defaultValue={c?.postalCode} />
              <Field label="Ville" name="city" defaultValue={c?.city} />
              <Field className="sm:col-span-2" label="Site web" name="website" defaultValue={c?.website} />
            </div>
          </Card>
          <Card title="Suivi commercial">
            <div className="grid gap-4 sm:grid-cols-2">
              <Select label="Statut" name="status" defaultValue={c?.status ?? "nouveau"} options={STATUSES.map((s) => ({ value: s.key, label: s.label }))} />
              <Select label="Segment" name="segment" defaultValue={c?.segment ?? "prospect"} options={SEGMENTS.map((s) => ({ value: s.key, label: s.label }))} />
              <Field label="Montant estimé (€ HT)" name="estimatedValue" type="number" defaultValue={c?.estimatedValue} />
              <Field label="Étiquettes (séparées par des virgules)" name="tags" defaultValue={c?.tags.join(", ")} placeholder="camping, salon-2026, loire" />
              <TextArea className="sm:col-span-2" label="Notes" name="notes" defaultValue={c?.notes} rows={4} />
            </div>
          </Card>
          <Card title="Origine & consentement (RGPD)">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Provenance" name="source" defaultValue={c?.source} placeholder="Salon, recommandation, fichier…" />
              <Select label="Base légale des e-mails" name="consent" defaultValue={c?.consent ?? "b2b"} options={CONSENTS.map((s) => ({ value: s.key, label: s.label }))} />
              <Field className="sm:col-span-2" label="Origine des données" name="originNote" defaultValue={c?.originNote} placeholder="Ex. carte de visite salon des maires 2026" />
              <div className="sm:col-span-2"><Toggle label="Ne plus envoyer d'e-mails de prospection" name="unsubscribed" defaultChecked={c?.unsubscribed} hint={c?.unsubscribedAt ? `Désinscrit le ${c.unsubscribedAt.toLocaleDateString("fr-FR")}.` : "Coché automatiquement quand le contact se désinscrit."} /></div>
              <div className="sm:col-span-2"><Toggle label="Ne plus contacter du tout (e-mail et téléphone)" name="doNotContact" defaultChecked={c?.doNotContact} hint={c?.doNotContactAt ? `Demandé le ${c.doNotContactAt.toLocaleDateString("fr-FR")}. Exclu des campagnes et des e-mails directs.` : "Droit d'opposition : coché automatiquement si le contact le demande depuis un e-mail."} /></div>
              <div className="sm:col-span-2"><Toggle label="Adresse e-mail invalide" name="bounced" defaultChecked={c?.bounced} hint={c?.bounced ? `${c.bouncedAt ? `Détectée le ${c.bouncedAt.toLocaleDateString("fr-FR")}` : "Détectée"}${c.bounceReason ? ` : ${c.bounceReason}` : ""}. Décochez après avoir corrigé l'adresse.` : "Cochée automatiquement quand un e-mail est refusé (adresse inexistante)."} /></div>
            </div>
          </Card>
          <SubmitButton />
        </form>

        <div className="order-first min-w-0 space-y-6 lg:order-none lg:col-span-2">
          {c && (
            <>
              <Card title="Listes de diffusion">
                <form action={setContactLists.bind(null, c.id)} className="space-y-2">
                  {allLists.length ? allLists.map((l) => (
                    <label key={l.id} className="flex items-center gap-2 text-sm"><input type="checkbox" name="listIds" value={l.id} defaultChecked={c.lists.some((m) => m.listId === l.id)} className="accent-brand-500" /> {l.name}</label>
                  )) : <p className="text-sm text-ink/55">Aucune liste. <Link href="/admin/listes" className="text-brand-600 underline">Créer une liste</Link></p>}
                  {allLists.length > 0 && <SubmitButton label="Mettre à jour" />}
                </form>
              </Card>
              <div id="campagnes" className="scroll-mt-24">
                <Card title="Campagnes">
                  {sp.campagne && (
                    <p className={`mb-3 rounded-xl px-3 py-2 text-sm ${sp.campagne === "ok" ? "bg-brand-50 text-brand-800" : "bg-amber-50 text-amber-900"}`}>
                      {sp.campagne === "ok" ? "Contact ajouté à la campagne : il recevra l'e-mail au rythme d'envoi." : sp.campagne === "deja" ? "Ce contact fait déjà partie de cette campagne." : sp.campagne === "doublon" ? "Doublon évité : ce contact a déjà reçu ce message via une autre campagne." : "Contact exclu : désinscrit, adresse invalide ou « ne plus contacter »."}
                    </p>
                  )}
                  {c.recipients.length > 0 ? (
                    <ul className="mb-4 space-y-2 text-sm">
                      {c.recipients.map((r) => (
                        <li key={r.id} className="flex justify-between gap-2">
                          <Link href={`/admin/campagnes/${r.campaignId}`} className="min-w-0 truncate hover:text-brand-600">{r.campaign.name}</Link>
                          <span className="shrink-0 text-xs text-ink/55">{r.bouncedAt ? "❌ adresse invalide" : r.unsubscribedAt ? "désinscrit" : r.clickedAt ? `✅ cliqué · lu le ${(r.openedAt ?? r.clickedAt).toLocaleDateString("fr-FR")}` : r.openedAt ? `👁 lu le ${r.openedAt.toLocaleDateString("fr-FR")}${r.opens > 1 ? ` (${r.opens}×)` : ""}` : r.status === "envoye" ? "envoyé, non lu" : r.status === "attente" ? "en attente d'envoi" : r.status}</span>
                        </li>
                      ))}
                    </ul>
                  ) : <p className="mb-4 text-sm text-ink/55">N'a encore reçu aucune campagne.</p>}
                  {c.unsubscribed || c.bounced || c.doNotContact ? (
                    <p className="text-xs text-ink/55">Ce contact ne peut pas être ajouté à une campagne ({c.doNotContact ? "ne plus contacter" : c.bounced ? "adresse invalide" : "désinscrit"}).</p>
                  ) : (() => {
                    const inside = new Set(c.recipients.map((r) => r.campaignId));
                    const choices = openCampaigns.filter((x) => !inside.has(x.id));
                    return choices.length ? (
                      <form action={addContactToCampaign.bind(null, c.id)} className="flex flex-wrap gap-2">
                        <select name="campaignId" required defaultValue="" className="field min-w-0 flex-1 !py-2.5">
                          <option value="" disabled>Choisir une campagne…</option>
                          {choices.map((x) => <option key={x.id} value={x.id}>{x.name} · {CAMPAIGN_STATUS[x.status]?.label ?? x.status}</option>)}
                        </select>
                        <button className="btn-dark !py-2.5">Ajouter à la campagne</button>
                      </form>
                    ) : <p className="text-xs text-ink/55">Aucune autre campagne ouverte. <Link href="/admin/campagnes/nouveau" className="text-brand-600 underline">Créer une campagne</Link></p>;
                  })()}
                </Card>
              </div>
              <Card title="Envoyer un e-mail">
                <MailComposer action={sendContactEmail.bind(null, c.id)} disabled={c.bounced ? "Adresse invalide : envoi désactivé." : c.doNotContact ? "Ce contact a demandé à ne plus être contacté." : undefined} />
              </Card>
              <Card title="Ajouter à l'historique">
                <NoteComposer action={addActivity.bind(null, c.id)} types />
              </Card>
              <Card title={`Historique 360 (${c.activities.length})`}>
                <div id="historique"><Timeline items={c.activities} linkInquiries /></div>
              </Card>
              {c.inquiries.length > 0 && (
                <Card title="Demandes du site">
                  <ul className="space-y-2 text-sm">{c.inquiries.map((q) => <li key={q.id}><Link href={`/admin/demandes/${q.id}`} className="hover:text-brand-600">{q.type} · {q.vehicleRef ?? q.subject ?? "—"} · {q.createdAt.toLocaleDateString("fr-FR")}</Link></li>)}</ul>
                </Card>
              )}
              <DeleteButton action={deleteContact.bind(null, c.id)} label="Supprimer le contact" confirmText="Supprimer ce contact et tout son historique ?" />
            </>
          )}
        </div>
      </div>
    </>
  );
}
