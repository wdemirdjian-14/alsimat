import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { CheckCircle2, Phone } from "lucide-react";
import { db } from "@/lib/db";
import { DEFAULT_FLYER, type Flyer } from "@/lib/email-template";
import { FLEET, recipientByToken, registerInterest } from "@/lib/interest";
import { telHref } from "@/lib/site";

export const metadata: Metadata = { title: "Je suis intéressé", robots: { index: false, follow: false } };

const Y = "bg-[#ffe93b]", BLUE = "text-[#1f23c9]";

/** Page ouverte par le bouton « Je suis intéressé » d'un e-mail : une confirmation et c'est envoyé. */
export default async function InterestPage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ ok?: string }> }) {
  const { token } = await params;
  const done = (await searchParams).ok;
  const preview = token.startsWith("apercu-");
  const r = preview ? null : await recipientByToken(token);
  const campaign = r?.campaign ?? (preview ? await db.campaign.findUnique({ where: { id: token.slice(7) } }) : null);
  const f = { ...DEFAULT_FLYER, ...((campaign?.flyer ?? {}) as Flyer) };
  const c = r?.contact;

  async function confirm(fd: FormData) {
    "use server";
    if (token.startsWith("apercu-")) redirect(`/interet/${token}?ok=1`);
    await registerInterest(token, { phone: String(fd.get("phone") ?? ""), fleet: String(fd.get("fleet") ?? ""), when: String(fd.get("when") ?? ""), message: String(fd.get("message") ?? "") });
    redirect(`/interet/${token}?ok=1`);
  }

  if (!r && !preview) {
    return (
      <div className="container-x max-w-xl pt-40 pb-24 text-center">
        <h1 className="text-3xl font-extrabold">Ce lien a expiré</h1>
        <p className="mt-4 text-ink-soft">Pas de souci : appelez-nous ou laissez-nous un message.</p>
        <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
          <a href={telHref(f.phone)} className="btn-primary">{f.phone}</a>
          <Link href="/conversion-lithium#devis" className="btn-ghost text-ink">Demander un devis</Link>
        </div>
      </div>
    );
  }
  const greeting = c?.firstName ? `Merci ${c.firstName} !` : "Merci !";
  return (
    <section className={`${Y} min-h-[80vh] pt-28 pb-20 sm:pt-36`}>
      <style>{".mobile-cta{display:none}"}</style>
      <div className="container-x max-w-xl">
        {done || r?.interestedAt ? (
          <div className="rounded-[2rem] bg-white p-8 text-center shadow-xl sm:p-10">
            <CheckCircle2 className="mx-auto h-16 w-16 text-[#1f23c9]" aria-hidden />
            <h1 className={`mt-4 font-display text-3xl font-black ${BLUE}`}>{greeting}</h1>
            <p className="mt-3 text-lg text-[#16184d]">C'est bien noté : nous vous rappelons très vite avec un devis{c?.company ? ` pour ${c.company}` : ""}.</p>
            <p className="mt-6 text-sm text-ink-soft">Pressé ? Appelez-nous directement :</p>
            <a href={telHref(f.phone)} className="mt-1 inline-flex items-center gap-2 font-display text-3xl font-black text-[#d0021b]"><Phone className="h-6 w-6" /> {f.phone}</a>
            <p className="mt-8"><Link href="/conversion-lithium" className="font-semibold text-[#1f23c9] underline">Voir les détails de la conversion lithium</Link></p>
            {preview && <p className="mt-6 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-900">Aperçu : rien n'a été enregistré.</p>}
          </div>
        ) : (
          <form action={confirm} className="rounded-[2rem] bg-white p-6 shadow-xl sm:p-10">
            <p className={`text-xs font-bold tracking-[0.2em] uppercase ${BLUE}`}>{f.priceLabel} · {f.price}</p>
            <h1 className={`mt-2 font-display text-3xl font-black sm:text-4xl ${BLUE}`}>On vous rappelle ?</h1>
            <p className="mt-2 text-[#16184d]">{c ? <>Pour <strong>{c.company || c.email}</strong>. </> : null}Un conseiller Alsimat vous rappelle avec un devis, sans engagement.</p>
            <label className="mt-6 block"><span className="label">Votre téléphone</span>
              <input name="phone" type="tel" defaultValue={c?.phone ?? ""} placeholder="06 12 34 56 78" className="field !text-lg" autoComplete="tel" />
            </label>
            <fieldset className="mt-4">
              <legend className="label">Combien de golfettes ? <span className="font-normal text-ink/50">(facultatif)</span></legend>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {FLEET.map((x) => (
                  <label key={x} className="cursor-pointer rounded-xl border border-ink/10 px-3 py-2.5 text-center text-sm font-semibold has-[:checked]:border-[#1f23c9] has-[:checked]:bg-[#1f23c9] has-[:checked]:text-white">
                    <input type="radio" name="fleet" value={x} className="sr-only" /> {x}
                  </label>
                ))}
              </div>
            </fieldset>
            <label className="mt-4 block"><span className="label">Meilleur moment pour vous appeler <span className="font-normal text-ink/50">(facultatif)</span></span>
              <select name="when" className="field" defaultValue="">
                <option value="">Peu importe</option><option>Le matin</option><option>Le midi</option><option>L'après-midi</option><option>En fin de journée</option>
              </select>
            </label>
            <details className="mt-4 text-sm"><summary className="cursor-pointer font-semibold text-[#1f23c9]">Ajouter un message</summary>
              <textarea name="message" rows={3} className="field mt-2" placeholder="Marque et modèle de vos golfettes, questions…" />
            </details>
            <button className="mt-6 w-full rounded-full bg-[#d0021b] px-6 py-4 text-lg font-black text-white transition hover:bg-[#a90016]">Oui, rappelez-moi</button>
            <p className="mt-3 text-center text-xs text-ink/50">Vos informations servent uniquement à vous recontacter. <Link href="/confidentialite" className="underline">Confidentialité</Link></p>
          </form>
        )}
      </div>
    </section>
  );
}
