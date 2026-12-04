import Link from "next/link";
import { Settings } from "lucide-react";
import { Badge, Empty, NewButton, Notice, PageTitle } from "@/components/admin/ui";
import { db } from "@/lib/db";
import { CAMPAIGN_STATUS } from "@/lib/campaign-labels";
import { CAMPAIGN_TEMPLATES } from "@/lib/campaign-templates";
import { Card } from "@/components/admin/ui";
import { marketingConfigured } from "@/lib/mail";

export const metadata = { title: "Campagnes e-mail" };


export default async function CampaignsPage({ searchParams }: { searchParams: Promise<{ ok?: string }> }) {
  const campaigns = await db.campaign.findMany({ orderBy: { createdAt: "desc" } });
  const stats = await db.campaignRecipient.groupBy({ by: ["campaignId"], _count: { _all: true, openedAt: true, clickedAt: true } });
  const sent = await db.campaignRecipient.groupBy({ by: ["campaignId"], where: { status: "envoye" }, _count: true });
  const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)} %` : "—");
  return (
    <>
      <PageTitle title="Campagnes e-mail" subtitle="Prospection et information de vos contacts." action={<div className="flex flex-wrap gap-2"><Link href="/admin/parametres#envoi" title="Paramètres d'envoi" aria-label="Paramètres d'envoi" className="btn-ghost !px-3 !py-2.5 text-ink"><Settings className="h-4 w-4" /></Link><Link href="/admin/emails" className="btn-ghost !py-2.5 text-ink">E-mail unique</Link><NewButton href="/admin/campagnes/nouveau" label="Nouvelle campagne" /></div>} />
      <Notice ok={(await searchParams).ok} />
      {!marketingConfigured() && (
        <p className="mb-6 rounded-xl bg-amber-50 p-4 text-sm text-amber-800">Aucun serveur d'envoi n'est configuré : les campagnes peuvent être préparées mais pas envoyées. Voir <strong>Marketing & SEA → Envoi des e-mails</strong>.</p>
      )}
      <Card title="Partir d'un modèle prêt à envoyer" className="mb-8">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {CAMPAIGN_TEMPLATES.map((t) => (
            <Link key={t.key} href={`/admin/campagnes/nouveau?modele=${t.key}`} className={t.featured ? "rounded-2xl border-2 border-[#1f23c9] bg-[#ffe93b]/40 p-4 transition hover:bg-[#ffe93b]/70" : "rounded-2xl border border-ink/10 p-4 transition hover:border-brand-500 hover:bg-brand-50"}>
              <p className="font-semibold">{t.label}</p>
              <p className="mt-1 text-xs text-ink/55">{t.audience}</p>
              <p className="mt-2 text-xs text-brand-700">« {t.subject} »</p>
            </Link>
          ))}
        </div>
      </Card>
      {campaigns.length > 0 && (
        <ul className="mb-8 space-y-2 md:hidden">
          {campaigns.map((c) => {
            const s = stats.find((x) => x.campaignId === c.id)?._count;
            const n = sent.find((x) => x.campaignId === c.id)?._count ?? 0;
            const total = s?._all ?? 0;
            return (
              <li key={c.id}>
                <Link href={`/admin/campagnes/${c.id}`} className="block rounded-2xl border border-ink/10 bg-white p-4 active:bg-sand">
                  <span className="flex items-center gap-2"><span className="flex-1 truncate font-semibold">{c.name}</span><Badge tone={CAMPAIGN_STATUS[c.status]?.tone}>{CAMPAIGN_STATUS[c.status]?.label}</Badge></span>
                  <span className="mt-0.5 block truncate text-xs text-ink/50">{c.subject}</span>
                  {total > 0 && <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-ink/5"><span className="block h-full bg-brand-500" style={{ width: `${Math.round((n / total) * 100)}%` }} /></span>}
                  <span className="mt-2 grid grid-cols-3 text-center text-xs text-ink/55">
                    <span><strong className="block text-sm text-ink">{n}{total ? `/${total}` : ""}</strong>envoyés</span>
                    <span><strong className="block text-sm text-ink">{pct(s?.openedAt ?? 0, n)}</strong>ouverture</span>
                    <span><strong className="block text-sm text-ink">{pct(s?.clickedAt ?? 0, n)}</strong>clics</span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      {!campaigns.length ? <Empty>Aucune campagne. Créez-en une : objet, message, audience, puis envoi test avant lancement.</Empty> : (
        <div className="hidden overflow-x-auto md:block rounded-2xl border border-ink/10 bg-white">
          <table className="w-full text-sm">
            <thead className="bg-sand text-left text-xs text-ink/55 uppercase"><tr><th className="p-3">Campagne</th><th className="p-3">Statut</th><th className="p-3">Envoyés</th><th className="p-3">Ouverture</th><th className="p-3">Clics</th></tr></thead>
            <tbody className="divide-y divide-ink/5">
              {campaigns.map((c) => {
                const s = stats.find((x) => x.campaignId === c.id)?._count;
                const n = sent.find((x) => x.campaignId === c.id)?._count ?? 0;
                return (
                  <tr key={c.id} className="hover:bg-sand/50">
                    <td className="p-3"><Link href={`/admin/campagnes/${c.id}`} className="font-semibold hover:text-brand-600">{c.name}</Link><span className="block text-xs text-ink/50">{c.subject}</span></td>
                    <td className="p-3"><Badge tone={CAMPAIGN_STATUS[c.status]?.tone}>{CAMPAIGN_STATUS[c.status]?.label}</Badge>{c.scheduledAt && c.status === "programmee" && <span className="block text-xs text-ink/50">{c.scheduledAt.toLocaleString("fr-FR")}</span>}</td>
                    <td className="p-3">{n}{s ? ` / ${s._all}` : ""}</td>
                    <td className="p-3">{pct(s?.openedAt ?? 0, n)}</td>
                    <td className="p-3">{pct(s?.clickedAt ?? 0, n)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
