import { RefreshCw } from "lucide-react";
import { SubmitButton } from "@/components/admin/form-parts";
import { Badge, Field, Toggle } from "@/components/admin/ui";
import { bounceState, imapConfig } from "@/lib/bounces";
import { db } from "@/lib/db";
import { dailyCap, frDay, inSendingWindow, schedule, startOfParisDay, warmupDay, parisParts } from "@/lib/send-rate";
import { getSetting } from "@/lib/settings";
import { checkBouncesNow, saveMarketing } from "@/app/admin/actions/marketing";

const nf = new Intl.NumberFormat("fr-FR");

/** Réglages du rythme d'envoi (plafond horaire, plage, chauffe progressive) + suivi des adresses invalides. */
export async function SendingSettings({ back }: { back: string }) {
  const m = await getSetting("marketing");
  const now = new Date();
  const [sentToday, sentHour, waiting, bounced, state] = await Promise.all([
    db.campaignRecipient.count({ where: { sentAt: { gte: startOfParisDay(now) } } }),
    db.campaignRecipient.count({ where: { sentAt: { gte: new Date(now.getTime() - 3600_000) } } }),
    db.campaignRecipient.count({ where: { status: "attente", campaign: { status: "envoi" } } }),
    db.contact.count({ where: { bounced: true } }),
    bounceState(),
  ]);
  const cap = dailyCap(m, now);
  const plan = schedule(m, 10, now);
  const max = Math.max(...plan.map((p) => p.cap), 1);
  const day = m.warmupStartedAt ? warmupDay(m, parisParts(now).ymd) + 1 : 0;
  const imap = imapConfig();
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          ["Envoyés aujourd'hui", `${nf.format(sentToday)} / ${nf.format(cap)}`],
          ["Dernière heure", `${nf.format(sentHour)} / ${nf.format(m.perHour)}`],
          ["En file d'attente", nf.format(waiting)],
          ["État", inSendingWindow(m, now) ? "Plage d'envoi ouverte" : "Hors plage : en pause"],
        ].map(([k, v]) => (
          <div key={k} className="rounded-2xl border border-ink/10 bg-white p-3"><p className="text-xs text-ink/55">{k}</p><p className="mt-1 font-display font-bold">{v}</p></div>
        ))}
      </div>

      <form action={saveMarketing.bind(null, back)} className="space-y-4">
        <input type="hidden" name="rateForm" value="1" />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="E-mails par heure (maximum)" name="perHour" type="number" defaultValue={m.perHour} hint="Envoi lissé minute par minute. Conseillé : 30 à 100 avec une boîte IONOS." />
          <Field label="Plafond par jour (après la chauffe)" name="dailyLimit" type="number" defaultValue={m.dailyLimit} />
          <Field label="Envoyer de (heure)" name="sendFrom" type="number" defaultValue={m.sendFrom} />
          <Field label="Jusqu'à (heure)" name="sendTo" type="number" defaultValue={m.sendTo} hint="Heure de Paris." />
        </div>
        <Toggle label="Du lundi au vendredi uniquement" name="weekdaysOnly" defaultChecked={m.weekdaysOnly} hint="Les professionnels lisent leurs e-mails en semaine : meilleur taux de lecture." />
        <Toggle label="Chauffe progressive de l'adresse d'envoi" name="warmup" defaultChecked={m.warmup}
          hint={m.warmupStartedAt ? `Démarrée le ${frDay(m.warmupStartedAt)} · jour d'envoi n° ${day} · plafond du jour : ${nf.format(cap)}` : "Démarre automatiquement au premier envoi de campagne."} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Volume du 1er jour" name="warmupStart" type="number" defaultValue={m.warmupStart} />
          <Field label="Augmentation par jour d'envoi (%)" name="warmupGrowth" type="number" defaultValue={m.warmupGrowth} />
        </div>
        {m.warmupStartedAt && (
          <label className="flex items-center gap-2 text-sm text-ink/70"><input type="checkbox" name="resetWarmup" className="h-4 w-4 accent-brand-500" /> Recommencer la chauffe depuis le début (après une longue pause ou un blocage)</label>
        )}
        <SubmitButton />
      </form>

      <div>
        <p className="label">Prévision des 10 prochains jours d'envoi</p>
        <div className="flex h-32 items-end gap-1.5 rounded-2xl bg-sand p-3">
          {plan.map((p) => (
            <div key={p.ymd} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1">
              <span className="text-[10px] font-semibold text-ink/70">{nf.format(p.cap)}</span>
              <div className="w-full rounded-t-md bg-brand-500" style={{ height: `${Math.max(4, (p.cap / max) * 70)}%` }} />
              <span className="truncate text-[10px] text-ink/50">{frDay(p.ymd).replace(".", "")}</span>
            </div>
          ))}
        </div>
        <p className="mt-2 text-xs text-ink/55">Le volume tient compte du plafond horaire × la plage d'envoi. Si le serveur refuse les envois (spam, débit), les campagnes se mettent en pause automatiquement et vous êtes prévenu.</p>
      </div>

      <div className="rounded-2xl border border-ink/10 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-semibold">Adresses invalides <Badge tone={bounced ? "red" : "green"}>{nf.format(bounced)}</Badge></p>
          {imap && <form action={checkBouncesNow.bind(null, back)}><button className="btn-ghost !py-2 text-sm text-ink"><RefreshCw className="h-4 w-4" /> Vérifier maintenant</button></form>}
        </div>
        <p className="mt-2 text-sm text-ink/60">
          Refus immédiat du serveur : détecté à l'envoi.{" "}
          {imap
            ? <>Avis de non-remise reçus plus tard dans <strong>{imap.user}</strong> : lus automatiquement toutes les 10 minutes{state.checkedAt ? ` (dernière lecture ${new Date(state.checkedAt).toLocaleString("fr-FR", { timeZone: "Europe/Paris", dateStyle: "short", timeStyle: "short" })})` : ""}.</>
            : <>Lecture des avis de non-remise : non configurée (ajoutez IMAP_HOST, ou utilisez une boîte IONOS dans SMTP_*).</>}
        </p>
        {state.error && <p className="mt-2 rounded-xl bg-red-50 px-3 py-2 text-xs text-red-700">Dernière lecture en erreur : {state.error}</p>}
        <a href="/admin/contacts?mail=invalides" className="mt-2 inline-block text-sm font-semibold text-brand-600 underline">Voir les adresses invalides</a>
      </div>
    </div>
  );
}
