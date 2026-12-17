import Link from "next/link";
import type { Campaign } from "@prisma/client";
import { Repeat } from "lucide-react";
import { Badge, Card } from "@/components/admin/ui";
import { CAMPAIGN_STATUS } from "@/lib/campaign-labels";
import { db } from "@/lib/db";
import { FOLLOW_UPS } from "@/lib/follow-up";
import { createFollowUp } from "../../../actions/campaigns";

const nf = new Intl.NumberFormat("fr-FR");
const REACH = { unsubscribed: false, bounced: false, doNotContact: false };

/** « Rebondir » : relancer une partie des destinataires (ont cliqué, ont ouvert, n'ont pas ouvert…). */
export async function FollowUp({ c }: { c: Campaign }) {
  const sent = await db.campaignRecipient.count({ where: { campaignId: c.id, status: "envoye" } });
  if (!sent) return null;
  const [counts, children] = await Promise.all([
    Promise.all(Object.entries(FOLLOW_UPS).map(async ([k, f]) => [k, await db.campaignRecipient.count({ where: { campaignId: c.id, ...f.where, interestedAt: null, contact: REACH } })] as const)),
    db.campaign.findMany({ where: { parentId: c.id }, orderBy: { createdAt: "desc" }, select: { id: true, name: true, status: true, followUp: true, _count: { select: { recipients: true } } } }),
  ]);
  const n = Object.fromEntries(counts) as Record<string, number>;
  return (
    <div id="relancer" className="scroll-mt-24">
      <Card title="Rebondir sur cette campagne">
        <p className="mb-4 text-sm text-ink/60">Envoyez une relance à une partie des destinataires. Une nouvelle campagne est préparée avec un texte de relance que vous pouvez modifier avant de l'envoyer.</p>
        <form action={createFollowUp.bind(null, c.id)} className="space-y-2">
          {Object.entries(FOLLOW_UPS).map(([k, f], i) => (
            <label key={k} className={`flex cursor-pointer items-start gap-3 rounded-xl border border-ink/10 p-3 has-[:checked]:border-brand-500 has-[:checked]:bg-brand-50 ${n[k] ? "" : "opacity-50"}`}>
              <input type="radio" name="kind" value={k} defaultChecked={i === 0} disabled={!n[k]} required className="mt-1 accent-brand-500" />
              <span className="min-w-0 flex-1"><span className="block font-semibold">{f.label}</span><span className="block text-xs text-ink/55">{f.hint}</span></span>
              <span className="font-display text-lg font-bold">{nf.format(n[k])}</span>
            </label>
          ))}
          <label className="flex items-center gap-2 pt-1 text-sm text-ink/70"><input type="checkbox" name="excludeInterested" defaultChecked className="h-4 w-4 accent-brand-500" /> Exclure ceux qui ont déjà demandé à être rappelés</label>
          <button className="btn-primary mt-2 !py-2.5"><Repeat className="h-4 w-4" /> Préparer la relance</button>
          <p className="text-xs text-ink/50">Désinscrits, adresses invalides et « ne plus contacter » sont toujours exclus.{c.status === "envoi" ? " L'envoi est encore en cours : les chiffres vont évoluer." : ""}</p>
        </form>
        {children.length > 0 && (
          <div className="mt-5 border-t border-ink/5 pt-4">
            <p className="label">Relances déjà créées</p>
            <ul className="space-y-2 text-sm">
              {children.map((x) => (
                <li key={x.id} className="flex items-center justify-between gap-2">
                  <Link href={`/admin/campagnes/${x.id}`} className="min-w-0 truncate hover:text-brand-600">{FOLLOW_UPS[x.followUp ?? ""]?.label ?? x.name} · {nf.format(x._count.recipients)}</Link>
                  <Badge tone={CAMPAIGN_STATUS[x.status]?.tone}>{CAMPAIGN_STATUS[x.status]?.label}</Badge>
                </li>
              ))}
            </ul>
          </div>
        )}
      </Card>
    </div>
  );
}
