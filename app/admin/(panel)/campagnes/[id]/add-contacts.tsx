import Link from "next/link";
import type { Campaign } from "@prisma/client";
import { RefreshCw, Search, UserPlus } from "lucide-react";
import { Card } from "@/components/admin/ui";
import { OPEN_STATUSES, plannedRecipients } from "@/lib/campaign-ops";
import { hasAudience, type Audience } from "@/lib/crm";
import { db } from "@/lib/db";
import { addToCampaign, refreshAudience } from "../../../actions/campaigns";

const nf = new Intl.NumberFormat("fr-FR");

/** Ajout de contacts à une campagne (y compris pendant l'envoi) : recherche + audience mise à jour. */
export async function AddContacts({ c, q, result }: { c: Campaign; q?: string; result?: string }) {
  if (!OPEN_STATUSES.includes(c.status)) return null;
  const base = `/admin/campagnes/${c.id}`;
  const launched = ["envoi", "pause", "envoyee"].includes(c.status);
  const term = q?.trim();
  const [found, planned] = await Promise.all([
    term
      ? db.contact.findMany({
          where: { OR: ["email", "firstName", "lastName", "company", "city", "postalCode"].map((k) => ({ [k]: { contains: term, mode: "insensitive" as const } })) },
          include: { recipients: { where: { campaignId: c.id }, select: { status: true } } }, take: 20, orderBy: { company: "asc" },
        })
      : [],
    plannedRecipients(c),
  ]);
  const [added, already, skipped, dup] = (result ?? "").split("-").map(Number);
  return (
    <div id="ajouter" className="scroll-mt-24">
      <Card title="Ajouter des contacts">
        {result && (
          <p className="mb-4 rounded-xl bg-brand-50 px-3 py-2 text-sm text-brand-800">
            {added ? `${nf.format(added)} contact(s) ajouté(s)${launched ? " : ils partent au rythme d'envoi." : "."}` : "Aucun nouveau contact ajouté."}
            {already ? ` ${already} déjà dans la campagne.` : ""}{skipped ? ` ${skipped} exclu(s) (désinscrit, adresse invalide ou ne plus contacter).` : ""}{dup ? ` ${dup} doublon(s) évité(s) : déjà reçu ce message via une autre campagne.` : ""}
          </p>
        )}
        <form action={`${base}#ajouter`} className="flex gap-2">
          <input name="q" defaultValue={term} placeholder="Nom, société, e-mail, ville…" className="field flex-1 !py-2.5" />
          <button className="btn-dark !py-2.5"><Search className="h-4 w-4" /> Chercher</button>
        </form>
        {term && (
          found.length ? (
            <form action={addToCampaign.bind(null, c.id)} className="mt-3">
              <ul className="divide-y divide-ink/5 rounded-2xl border border-ink/10">
                {found.map((x) => {
                  const inside = x.recipients.length > 0;
                  const why = x.doNotContact ? "ne plus contacter" : x.bounced ? "adresse invalide" : x.unsubscribed ? "désinscrit" : "";
                  return (
                    <li key={x.id}>
                      <label className={`flex items-center gap-3 px-3 py-2 text-sm ${inside || why ? "opacity-60" : "cursor-pointer hover:bg-sand"}`}>
                        <input type="checkbox" name="ids" value={x.id} disabled={inside || !!why} className="h-4 w-4 accent-brand-500" />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-semibold">{x.company || [x.firstName, x.lastName].filter(Boolean).join(" ") || x.email}</span>
                          <span className="block truncate text-xs text-ink/50">{x.email}{x.city ? ` · ${x.city}` : ""}</span>
                        </span>
                        {inside ? <span className="text-xs text-brand-700">déjà dans la campagne</span> : why && <span className="text-xs text-red-600">{why}</span>}
                      </label>
                    </li>
                  );
                })}
              </ul>
              <button className="btn-primary mt-3 !py-2.5"><UserPlus className="h-4 w-4" /> Ajouter la sélection</button>
            </form>
          ) : <p className="mt-3 text-sm text-ink/55">Aucun contact trouvé. <Link href="/admin/contacts/nouveau" className="text-brand-600 underline">Créer le contact</Link></p>
        )}
        {launched && hasAudience((c.audience ?? {}) as Audience) && (
          <form action={refreshAudience.bind(null, c.id)} className="mt-5 flex flex-wrap items-center gap-3 rounded-2xl bg-sand p-3 text-sm">
            <span className="flex-1">{planned.fromAudience ? <><strong>{nf.format(planned.fromAudience)}</strong> nouveau(x) contact(s) correspondent à l'audience de la campagne (import récent…).</> : "Tous les contacts de l'audience sont déjà dans la campagne."}</span>
            {planned.fromAudience > 0 && <button className="btn-ghost !py-2 text-ink"><RefreshCw className="h-4 w-4" /> Les ajouter</button>}
          </form>
        )}
        <p className="mt-4 text-xs text-ink/55">
          Pour en ajouter beaucoup : <Link href="/admin/contacts" className="underline">Contacts</Link> → filtrez ou cochez → Action « Ajouter à une campagne ». Depuis une fiche contact : bloc « Campagnes ».
        </p>
      </Card>
    </div>
  );
}
