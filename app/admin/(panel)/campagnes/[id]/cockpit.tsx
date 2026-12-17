import Link from "next/link";
import type { Campaign } from "@prisma/client";
import { AlertTriangle, CalendarClock, CheckCircle2, Circle, Pause, Play, Rocket, Settings, XCircle } from "lucide-react";
import { Badge } from "@/components/admin/ui";
import { CAMPAIGN_STATUS } from "@/lib/campaign-labels";
import { plannedRecipients } from "@/lib/campaign-ops";
import { sendState } from "@/lib/campaign-sender";
import { audienceWhere, hasAudience, type Audience } from "@/lib/crm";
import { db } from "@/lib/db";
import { marketingConfigured } from "@/lib/mail";
import { dailyCap, estimateEnd, frDateTime, inSendingWindow, nextWindow, parisParts, startOfParisDay, warmupDay } from "@/lib/send-rate";
import type { Marketing } from "@/lib/settings";
import { launchCampaign, pauseCampaign, unscheduleCampaign } from "../../../actions/campaigns";

const nf = new Intl.NumberFormat("fr-FR");
const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)} %` : "—");
const longDay = (ymd: string) => new Date(`${ymd}T12:00:00Z`).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });

function Check({ ok, warn, children }: { ok: boolean; warn?: boolean; children: React.ReactNode }) {
  return (
    <li className="flex items-start gap-2 text-sm">
      {ok ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" /> : warn ? <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" /> : <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-500" />}
      <span className={ok ? "text-ink/80" : warn ? "text-amber-900" : "text-red-700"}>{children}</span>
    </li>
  );
}

/** Pilotage d'une campagne : préparation et lancement, puis suivi de l'envoi en direct. */
export async function Cockpit({ c, mk, confirm }: { c: Campaign; mk: Marketing; confirm: boolean }) {
  const now = new Date();
  const a = (c.audience ?? {}) as Audience;
  const base = `/admin/campagnes/${c.id}`;
  const st = await sendState();
  const cooling = st.cooldownUntil && Date.parse(st.cooldownUntil) > Date.now() ? new Date(st.cooldownUntil) : null;
  const interested = await db.campaignRecipient.count({ where: { campaignId: c.id, interestedAt: { not: null } } });
  const [planned, byStatus, opened, clicked, invalid, unsub, sentToday, excluded] = await Promise.all([
    plannedRecipients(c),
    db.campaignRecipient.groupBy({ by: ["status"], where: { campaignId: c.id }, _count: true }),
    db.campaignRecipient.count({ where: { campaignId: c.id, openedAt: { not: null } } }),
    db.campaignRecipient.count({ where: { campaignId: c.id, clickedAt: { not: null } } }),
    db.campaignRecipient.count({ where: { campaignId: c.id, bouncedAt: { not: null } } }),
    db.campaignRecipient.count({ where: { campaignId: c.id, unsubscribedAt: { not: null } } }),
    db.campaignRecipient.count({ where: { sentAt: { gte: startOfParisDay(now) } } }),
    hasAudience(a) ? db.contact.count({ where: { ...audienceWhere(a), unsubscribed: undefined, bounced: undefined, doNotContact: undefined, OR: [{ unsubscribed: true }, { bounced: true }, { doNotContact: true }] } }) : 0,
  ]);
  const n = (s: string) => byStatus.find((x) => x.status === s)?._count ?? 0;
  const sent = n("envoye"), waiting = n("attente"), failed = n("echec"), ignored = n("ignore");
  const cap = dailyCap(mk, now);
  const open = inSendingWindow(mk, now);
  const next = nextWindow(mk, now);
  const launched = ["envoi", "pause", "envoyee"].includes(c.status);
  // Ce qui reste à partir : file d'attente (+ audience pas encore ajoutée tant que la campagne n'est pas lancée).
  const remaining = launched ? waiting : planned.total;
  const end = estimateEnd(mk, remaining, sentToday, now);
  const warmDay = mk.warmupStartedAt ? warmupDay(mk, parisParts(now).ymd) + 1 : 0;
  const rhythm = `${mk.perHour} e-mails/heure · ${mk.weekdaysOnly ? "lun.–ven. " : ""}${mk.sendFrom} h–${mk.sendTo} h · ${mk.warmup ? (warmDay ? `chauffe jour ${warmDay}` : "chauffe progressive") : "sans chauffe"} · plafond du jour ${nf.format(cap)}`;
  const smtp = marketingConfigured();
  const blocking = !smtp || planned.total === 0;
  const gear = <Link href={`${base}?reglages=1#reglages`} className="inline-flex items-center gap-1 font-semibold text-brand-600 hover:underline"><Settings className="h-3.5 w-3.5" /> Modifier le rythme</Link>;

  if (!launched) {
    return (
      <section className="mb-6 overflow-hidden rounded-3xl border border-ink/10 bg-white">
        <div className="flex flex-wrap items-center gap-3 border-b border-ink/5 bg-sand/60 px-5 py-4">
          <Badge tone={CAMPAIGN_STATUS[c.status]?.tone}>{CAMPAIGN_STATUS[c.status]?.label}</Badge>
          <p className="font-display text-lg font-bold">
            {c.status === "programmee" && c.scheduledAt ? <>Départ programmé : {frDateTime(c.scheduledAt)}</> : planned.total ? <>Prête à partir pour {nf.format(planned.total)} contact{planned.total > 1 ? "s" : ""}</> : "Choisissez les destinataires"}
          </p>
        </div>
        <div className="grid gap-6 p-5 md:grid-cols-2">
          <ul className="space-y-2">
            <Check ok={!!(c.subject && c.body)}>Message : « {c.subject} »</Check>
            <Check ok={planned.total > 0}>
              {planned.total ? <>{nf.format(planned.total)} destinataire(s){planned.already && planned.fromAudience ? ` (${nf.format(planned.fromAudience)} de l'audience + ${nf.format(planned.already)} ajoutés)` : planned.already ? " ajoutés à la main" : ""}</> : "Aucun destinataire : cochez une liste ou une catégorie ci-dessous, ou ajoutez des contacts."}
              {planned.duplicates > 0 && <span className="block text-xs text-brand-700">{nf.format(planned.duplicates)} doublon(s) évité(s) : ces contacts ont déjà reçu ce message via une autre campagne.</span>}
              {excluded > 0 && <span className="block text-xs text-ink/50">{nf.format(excluded)} contact(s) de l'audience exclus automatiquement (désinscrits, adresses invalides, ne plus contacter).</span>}
            </Check>
            <Check ok={!!c.testSentAt} warn>{c.testSentAt ? <>Envoi test fait le {c.testSentAt.toLocaleDateString("fr-FR")} à {c.testSentTo}</> : "Pas encore d'envoi test : vérifiez l'e-mail dans votre boîte avant de lancer."}</Check>
            <Check ok={!!mk.postalAddress} warn>{mk.postalAddress ? `Adresse postale en pied d'e-mail : ${mk.postalAddress}` : <>Adresse postale manquante en pied d'e-mail (obligatoire en prospection) : <Link href="/admin/marketing" className="underline">la renseigner</Link></>}</Check>
            <Check ok={smtp}>{smtp ? `Serveur d'envoi configuré · expéditeur « ${mk.senderName} »` : "Aucun serveur d'envoi configuré : impossible d'envoyer."}</Check>
          </ul>
          <div className="space-y-3 rounded-2xl bg-sand p-4 text-sm">
            <p className="flex items-start gap-2"><CalendarClock className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" /><span><strong>Rythme :</strong> {rhythm}. {gear}</span></p>
            {planned.total > 0 && <p><strong>Début :</strong> {open ? "immédiat" : next ? frDateTime(next) : "—"}<br /><strong>Fin estimée :</strong> {end ? longDay(end) : "—"}</p>}
          </div>
        </div>
        <div id="lancer" className="scroll-mt-24 border-t border-ink/5 p-5">
          {!confirm ? (
            <div className="flex flex-wrap items-center gap-3">
              <Link href={blocking ? "#" : `${base}?lancer=1#lancer`} aria-disabled={blocking} className={`btn-primary !py-3 ${blocking ? "pointer-events-none opacity-50" : ""}`}><Rocket className="h-4 w-4" /> {c.status === "programmee" ? "Lancer maintenant" : "Lancer la campagne"}</Link>
              {c.status === "programmee" && <form action={unscheduleCampaign.bind(null, c.id)}><button className="btn-ghost !py-3 text-ink">Annuler la programmation</button></form>}
              {blocking && <span className="text-sm text-red-700">Corrigez les points en rouge pour pouvoir lancer.</span>}
            </div>
          ) : (
            <form action={launchCampaign.bind(null, c.id)} className="space-y-4 rounded-2xl border-2 border-brand-500 bg-brand-50/50 p-5">
              <p className="font-display text-xl font-bold">Confirmer le lancement</p>
              <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
                <div><dt className="text-ink/55">Objet</dt><dd className="font-semibold">{c.subject}</dd></div>
                <div><dt className="text-ink/55">Expéditeur</dt><dd className="font-semibold">{mk.senderName}{mk.replyTo ? ` · réponses à ${mk.replyTo}` : ""}</dd></div>
                <div><dt className="text-ink/55">Destinataires</dt><dd className="font-semibold">{nf.format(planned.total)} contact(s)</dd></div>
                <div><dt className="text-ink/55">Calendrier</dt><dd className="font-semibold">Début {open ? "immédiat" : next ? frDateTime(next) : "—"} · fin estimée {end ? longDay(end) : "—"}</dd></div>
              </dl>
              {!c.testSentAt && <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900">⚠️ Aucun envoi test n'a été fait. Vous pouvez quand même lancer.</p>}
              <label className="block max-w-sm"><span className="label">Programmer plutôt (facultatif)</span><input type="datetime-local" name="scheduledAt" className="field" /></label>
              <div className="flex flex-wrap gap-3">
                <button className="btn-primary !py-3"><Rocket className="h-4 w-4" /> Confirmer et lancer</button>
                <Link href={base} className="btn-ghost !py-3 text-ink">Annuler</Link>
              </div>
              <p className="text-xs text-ink/55">Vous pourrez mettre en pause à tout moment, et ajouter des contacts pendant l'envoi.</p>
            </form>
          )}
        </div>
      </section>
    );
  }

  const total = sent + waiting + failed + ignored;
  const state =
    c.status === "envoyee" ? `Terminée${c.finishedAt ? ` le ${c.finishedAt.toLocaleDateString("fr-FR")}` : ""}`
    : c.status === "pause" ? "En pause"
    : cooling ? `Pause courte jusqu'à ${cooling.toLocaleTimeString("fr-FR", { timeZone: "Europe/Paris", hour: "2-digit", minute: "2-digit" })} : le serveur mail a refusé la connexion, nouvel essai automatique`
    : !open ? `En attente de la plage d'envoi · reprise ${next ? frDateTime(next) : "prochainement"}`
    : sentToday >= cap ? "Plafond du jour atteint · reprise au prochain jour d'envoi"
    : "Envoi en cours";
  return (
    <section className="mb-6 overflow-hidden rounded-3xl border border-ink/10 bg-white">
      <div className="flex flex-wrap items-center gap-3 border-b border-ink/5 bg-sand/60 px-5 py-4">
        <Badge tone={CAMPAIGN_STATUS[c.status]?.tone}>{CAMPAIGN_STATUS[c.status]?.label}</Badge>
        <p className="font-display text-lg font-bold">{state}</p>
        <div className="ml-auto flex flex-wrap gap-2">
          {c.status === "envoi" && <form action={pauseCampaign.bind(null, c.id)}><button className="btn-ghost !py-2 text-ink"><Pause className="h-4 w-4" /> Mettre en pause</button></form>}
          {c.status === "pause" && <form action={launchCampaign.bind(null, c.id)}><button className="btn-primary !py-2"><Play className="h-4 w-4" /> Reprendre l'envoi</button></form>}
        </div>
      </div>
      <div className="p-5">
        <div className="flex items-baseline justify-between text-sm">
          <span><strong className="font-display text-2xl">{nf.format(sent)}</strong> / {nf.format(total)} envoyés</span>
          <span className="text-ink/55">{pct(sent + failed + ignored, total)}</span>
        </div>
        <div className="mt-2 flex h-3 overflow-hidden rounded-full bg-ink/5">
          <span className="bg-brand-500" style={{ width: `${total ? (sent / total) * 100 : 0}%` }} />
          <span className="bg-red-400" style={{ width: `${total ? ((failed + ignored) / total) * 100 : 0}%` }} />
        </div>
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
          {([
            ["🔥 Intéressés", nf.format(interested), "interesses"],
            ["En attente", nf.format(waiting), "attente"],
            ["Lus", `${nf.format(opened)} · ${pct(opened, sent)}`, "lus"],
            ["Ont cliqué", `${nf.format(clicked)} · ${pct(clicked, sent)}`, "cliques"],
            ["Non lus", nf.format(Math.max(0, sent - opened - invalid)), "nonlus"],
            ["Adresses invalides", nf.format(invalid), "invalides"],
            ["Désinscrits", nf.format(unsub), "desinscrits"],
          ] as const).map(([k, v, view]) => (
            <Link key={k} href={`${base}?vue=${view}#suivi`} className="rounded-2xl border border-ink/10 p-3 transition hover:border-brand-500">
              <p className="text-xs text-ink/55">{k}</p><p className="mt-1 font-display text-lg font-bold">{v}</p>
            </Link>
          ))}
        </div>
        <div className="mt-5 flex flex-wrap items-start gap-x-6 gap-y-2 rounded-2xl bg-sand p-4 text-sm">
          <p><strong>Aujourd'hui :</strong> {nf.format(sentToday)} / {nf.format(cap)} e-mails (toutes campagnes)</p>
          {waiting > 0 && <p><strong>Fin estimée :</strong> {end ? longDay(end) : "—"}</p>}
          <p className="flex items-start gap-2"><CalendarClock className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" /><span>{rhythm}. {gear}</span></p>
          {c.startedAt && <p className="text-ink/55"><Circle className="mr-1 inline h-2 w-2 fill-brand-500 text-brand-500" />Lancée le {c.startedAt.toLocaleDateString("fr-FR")}</p>}
        </div>
      </div>
    </section>
  );
}
