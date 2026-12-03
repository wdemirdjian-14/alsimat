import Image from "next/image";
import Link from "next/link";
import { BatteryCharging, Camera, Download, Feather, Gauge, PlugZap, ShieldCheck, Truck, Wrench } from "lucide-react";
import { Breadcrumbs } from "@/components/site/breadcrumbs";
import { CtaBand } from "@/components/site/cta-band";
import { Faq, type FaqItem } from "@/components/site/faq";
import { InquiryForm } from "@/components/site/inquiry-form";
import { JsonLd } from "@/components/site/json-ld";
import { pageMetadata } from "@/lib/seo";
import { getCompany } from "@/lib/settings";
import { SITE_URL, telHref } from "@/lib/site";

export const metadata = pageMetadata({
  title: "Conversion lithium golfette : passez du plomb au lithium",
  description:
    "Votre golfette manque de puissance ? Alsimat remplace vos batteries plomb par une batterie lithium 105 Ah / 51,2 V garantie 5 ans : 2 980 € HT, chargeur inclus. Devis gratuit.",
  path: "/conversion-lithium",
  image: "/media/conversion-lithium-golfette.webp",
});

const PRICE_TTC = 3576;

const GAINS = [
  { icon: Gauge, title: "La pêche, jusqu'au bout", text: "Une tension stable du début à la fin de la charge : fini la golfette qui s'essouffle dans les côtes en fin de journée." },
  { icon: Feather, title: "Beaucoup plus légère", text: "Un pack lithium pèse une fraction d'un jeu de batteries plomb : moins de poids mort, plus de charge utile." },
  { icon: PlugZap, title: "Zéro entretien", text: "Plus d'eau distillée, plus de cosses sulfatées ni de dégazage dans le local de charge." },
  { icon: BatteryCharging, title: "Recharge plus rapide", text: "La batterie lithium accepte les recharges partielles, à la pause déjeuner comme le soir." },
];

const SIGNS = [
  "Elle ralentit nettement dans les montées",
  "L'autonomie a fondu en quelques saisons",
  "Il faut la recharger chaque midi",
  "Les batteries réclament de l'eau et des cosses propres",
];

const STEPS = [
  { icon: Camera, title: "Envoyez-nous une photo", text: "Marque, modèle, et une photo du compartiment batteries : nous confirmons la compatibilité et le prix exact." },
  { icon: Truck, title: "Direction l'atelier", text: "Vous déposez la golfette ou nous organisons le transport (en supplément)." },
  { icon: Wrench, title: "Conversion et contrôle", text: "Dépose du plomb, pose de la batterie lithium et du chargeur adapté, essais sur route." },
  { icon: ShieldCheck, title: "Repartez, garantie 5 ans", text: "Votre golfette revient avec une batterie garantie 5 ans et un SAV qui vous suit." },
];

const FAQ: FaqItem[] = [
  { q: "Combien coûte la conversion lithium d'une golfette ?", a: `Comptez 2 980 € HT (3 576 € TTC) pour une batterie lithium 105 Ah / 51,2 V avec chargeur 20 A, pose comprise dans nos ateliers. C'est un prix indicatif : le transport est en supplément, et nous établissons un devis précis pour votre modèle ou votre flotte.` },
  { q: "Ma golfette est-elle compatible ?", a: "Envoyez-nous la marque, le modèle et une photo du compartiment batteries (via le formulaire ou par e-mail). Nous vérifions la compatibilité et vous confirmons le prix avant toute intervention." },
  { q: "Quelle garantie sur la batterie lithium ?", a: "La batterie lithium posée par Alsimat est garantie 5 ans." },
  { q: "Où la conversion est-elle réalisée ?", a: "Exclusivement dans nos ateliers de Boismorand (Loiret, 45), pour garantir la qualité du montage et des essais. Vous pouvez déposer votre véhicule ou nous confier son transport, partout en France." },
  { q: "J'ai plusieurs golfettes : faites-vous des tarifs flotte ?", a: "Oui : campings, golfs, hôtels, collectivités… pour plusieurs véhicules, nous établissons un devis global et organisons les rotations pour que votre activité ne s'arrête pas." },
  { q: "Pourquoi passer du plomb au lithium plutôt que racheter des batteries plomb ?", a: "Le lithium est plus léger, sans entretien, se recharge plus vite et garde sa puissance jusqu'à la fin de la charge. Sur la durée de vie du véhicule, vous évitez plusieurs remplacements de batteries plomb et les interventions d'entretien qui vont avec." },
];

export default async function ConversionLithiumPage() {
  const company = await getCompany();
  return (
    <>
      <section className="relative isolate overflow-hidden bg-[#ffe93b] pt-28 pb-14 text-[#1f23c9] sm:pt-36 lg:pb-20">
        <div className="container-x grid items-center gap-10 lg:grid-cols-12">
          <div className="lg:col-span-6">
            <Breadcrumbs items={[{ name: "Conversion lithium", href: "/conversion-lithium" }]} />
            <p className="mt-6 text-sm font-bold tracking-[0.2em] uppercase">Atelier Alsimat · Conversion lithium</p>
            <h1 className="mt-3 font-display text-5xl leading-[0.95] font-black italic sm:text-6xl lg:text-7xl">Elle rame, votre golfette&nbsp;?</h1>
            <p className="mt-5 text-2xl font-bold text-[#16184d]">Passez du plomb au lithium.</p>
            <p className="mt-4 max-w-xl text-lg text-[#16184d]/80">Nous remplaçons les batteries plomb de votre golfette par une batterie lithium garantie 5 ans. Votre véhicule retrouve sa puissance, perd du poids et ne demande plus d'entretien.</p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <a href="#devis" className="inline-flex items-center justify-center gap-2 rounded-full bg-[#1f23c9] px-7 py-4 font-bold text-white transition hover:bg-[#16184d]">Demander mon devis</a>
              <a href={telHref(company.phone)} className="inline-flex items-center justify-center gap-2 rounded-full border-2 border-[#1f23c9] px-7 py-4 font-bold transition hover:bg-[#1f23c9] hover:text-white">{company.phone}</a>
            </div>
          </div>
          <div className="lg:col-span-6">
            <Image src="/media/conversion-lithium-golfette-illustration.webp" alt="Illustration d'une golfette électrique passée au lithium" width={1200} height={400} priority className="w-full" />
            <div className="mt-6 grid gap-3 rounded-[2rem] bg-[#1f23c9] p-3 text-white sm:grid-cols-2">
              <div className="rounded-[1.5rem] bg-[#7ef0ff] p-6 text-[#1f23c9]">
                <p className="font-display text-5xl font-black">5 ANS</p>
                <p className="mt-1 font-bold uppercase">de garantie sur la batterie</p>
              </div>
              <div className="flex flex-col justify-center p-4 sm:p-6">
                <p className="text-sm font-bold tracking-wide uppercase">Conversion lithium</p>
                <p className="mt-1 font-display text-4xl font-black">2 980 € HT*</p>
                <p className="text-white/80">3 576 € TTC</p>
              </div>
            </div>
            <p className="mt-3 text-xs text-[#16184d]/70">* Prix indicatif pour une batterie 105 Ah / 51,2 V et un chargeur 20 A. Conversion réalisée exclusivement dans nos ateliers. Frais de transport en sus.</p>
          </div>
        </div>
      </section>

      <section className="container-x py-16 lg:py-24">
        <div className="grid gap-10 lg:grid-cols-12">
          <div className="lg:col-span-5" data-reveal>
            <p className="eyebrow">Le bon diagnostic</p>
            <h2 className="section-title mt-3">4 signes que vos batteries plomb sont à bout</h2>
            <ul className="mt-8 space-y-3">
              {SIGNS.map((s) => (
                <li key={s} className="flex items-start gap-3 rounded-2xl bg-sand px-5 py-4 font-semibold text-ink"><span className="mt-0.5 text-xl" aria-hidden>⚡</span>{s}</li>
              ))}
            </ul>
            <p className="mt-6 text-ink-soft">Un seul de ces signes ? Avant de racheter un jeu de batteries plomb, comparez avec le lithium.</p>
          </div>
          <div className="grid gap-5 sm:grid-cols-2 lg:col-span-7">
            {GAINS.map((g, i) => (
              <div key={g.title} data-reveal style={{ "--reveal-delay": `${i * 80}ms` } as React.CSSProperties} className="rounded-3xl border border-ink/5 bg-white p-7 shadow-sm">
                <span className="grid h-12 w-12 place-items-center rounded-2xl bg-[#1f23c9] text-[#ffe93b]"><g.icon className="h-6 w-6" aria-hidden /></span>
                <h3 className="mt-5 text-xl font-bold text-ink">{g.title}</h3>
                <p className="mt-2 text-ink-soft">{g.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="bg-sand py-16 lg:py-24">
        <div className="container-x">
          <p className="eyebrow" data-reveal>Comment ça se passe</p>
          <h2 className="section-title mt-3" data-reveal>Une conversion simple, en 4 étapes</h2>
          <ol className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((s, i) => (
              <li key={s.title} data-reveal style={{ "--reveal-delay": `${i * 80}ms` } as React.CSSProperties} className="rounded-3xl bg-white p-7">
                <span className="grid h-12 w-12 place-items-center rounded-2xl bg-brand-500 text-white"><s.icon className="h-5 w-5" aria-hidden /></span>
                <p className="mt-5 font-bold text-ink">{i + 1}. {s.title}</p>
                <p className="mt-2 text-sm text-ink-soft">{s.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section id="devis" className="container-x grid scroll-mt-24 gap-10 py-16 lg:grid-cols-12 lg:py-24">
        <div className="lg:col-span-5" data-reveal>
          <p className="eyebrow">Devis gratuit</p>
          <h2 className="section-title mt-3">Votre golfette est-elle compatible&nbsp;?</h2>
          <p className="mt-4 text-ink-soft">Indiquez la marque, le modèle et le nombre de véhicules. Joignez une photo du compartiment batteries : nous vous répondons avec un prix ferme.</p>
          <p className="mt-6 text-ink-soft">Vous préférez en parler ? <a href={telHref(company.phone)} className="font-semibold text-brand-600 underline">{company.phone}</a> · <a href={`mailto:${company.email}`} className="font-semibold text-brand-600 underline">{company.email}</a></p>
          <a href="/media/flyer-conversion-lithium-alsimat.pdf" className="btn-ghost mt-6 text-ink" download><Download className="h-4 w-4" aria-hidden /> Télécharger le flyer (PDF)</a>
          <p className="mt-8 text-sm text-ink-soft">Besoin d'un entretien, d'une réparation ou d'un véhicule neuf ? Voir aussi notre <Link href="/sav" className="font-semibold text-brand-600 underline">service après-vente</Link> et <Link href="/gammes/golfette-utilitaire" className="font-semibold text-brand-600 underline">nos golfettes électriques</Link>.</p>
        </div>
        <div className="rounded-3xl border border-ink/10 bg-white p-6 shadow-xl shadow-ink/5 sm:p-10 lg:col-span-7">
          <InquiryForm type="devis" vehicleRef="Conversion lithium (plomb → lithium)" submitLabel="Recevoir mon devis de conversion" />
        </div>
      </section>

      <section className="container-x pb-8">
        <div className="grid gap-10 lg:grid-cols-12">
          <div className="lg:col-span-5" data-reveal>
            <p className="eyebrow">Questions fréquentes</p>
            <h2 className="section-title mt-3">Tout savoir sur la conversion lithium</h2>
          </div>
          <div className="lg:col-span-7"><Faq items={FAQ} /></div>
        </div>
      </section>

      <CtaBand title="Alsimat, votre spécialiste golfette en France" subtitle="Vente de golfettes neuves et d'occasion, conversion lithium, entretien et SAV sur site : un seul interlocuteur pour toute la vie de vos véhicules." phone={company.phone} />

      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "Service",
          name: "Conversion lithium de golfette électrique",
          serviceType: "Remplacement des batteries plomb par une batterie lithium",
          url: `${SITE_URL}/conversion-lithium`,
          image: `${SITE_URL}/media/conversion-lithium-golfette.webp`,
          areaServed: { "@type": "Country", name: "France" },
          provider: { "@id": `${SITE_URL}/#organization` },
          offers: {
            "@type": "Offer",
            price: PRICE_TTC,
            priceCurrency: "EUR",
            description: "Batterie lithium 105 Ah / 51,2 V et chargeur 20 A, garantie 5 ans, pose en atelier. Prix indicatif hors transport.",
            url: `${SITE_URL}/conversion-lithium#devis`,
          },
        }}
      />
    </>
  );
}
