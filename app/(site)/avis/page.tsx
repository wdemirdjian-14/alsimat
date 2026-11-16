import { notFound } from "next/navigation";
import { CtaBand } from "@/components/site/cta-band";
import { JsonLd } from "@/components/site/json-ld";
import { PageHero } from "@/components/site/page-hero";
import { QuoteCard, Stars, VideoTestimonialCard } from "@/components/site/testimonials";
import { getSections } from "@/lib/nav";
import { pageMetadata } from "@/lib/seo";
import { getCompany } from "@/lib/settings";
import { SITE_URL } from "@/lib/site";
import { getTestimonials, isVideo, ratingSummary, videoJsonLd } from "@/lib/testimonials";
import { cn } from "@/lib/utils";

export const metadata = pageMetadata({
  title: "Avis clients & témoignages vidéo | Alsimat",
  absoluteTitle: true,
  description: "Campings, collectivités, hôtels, entreprises : nos clients racontent en vidéo et par écrit leur expérience avec les golfettes et véhicules électriques Alsimat.",
  path: "/avis",
});

export default async function AvisPage() {
  if (!(await getSections()).avis) notFound();
  const [all, company] = await Promise.all([getTestimonials(), getCompany()]);
  const videos = all.filter(isVideo);
  const [hero, ...otherVideos] = videos;
  const quotes = all.filter((t) => !isVideo(t));
  const summary = ratingSummary(all);
  const ld = videos.map(videoJsonLd).filter(Boolean) as Record<string, unknown>[];

  return (
    <>
      <PageHero title="Ils roulent en Alsimat" eyebrow="Avis clients" subtitle="Campings, collectivités, hôtels, entreprises : nos clients racontent leur quotidien avec nos véhicules électriques." crumbs={[{ name: "Avis clients", href: "/avis" }]}>
        {summary && (
          <p className="mt-6 inline-flex flex-wrap items-center gap-3 rounded-full bg-white/10 px-5 py-2.5 text-white backdrop-blur">
            <Stars value={summary.average} className="text-lg" />
            <span className="font-display text-xl font-bold">{summary.average.toLocaleString("fr-FR")}/5</span>
            <span className="text-sm text-white/70">· {summary.count} avis{videos.length ? ` · ${videos.length} témoignage${videos.length > 1 ? "s" : ""} vidéo` : ""}</span>
          </p>
        )}
      </PageHero>

      {hero && (
        <section className="container-x py-16 lg:py-24">
          <div className={cn("grid items-center gap-10", !hero.vertical && "lg:grid-cols-12")}>
            <div className={cn(!hero.vertical && "lg:col-span-12")}><VideoTestimonialCard t={hero} big /></div>
          </div>
        </section>
      )}

      {otherVideos.length > 0 && (
        <section className="bg-sand py-16 lg:py-24">
          <div className="container-x">
            <h2 data-reveal className="section-title !text-3xl">Témoignages en vidéo</h2>
            <div className="mt-10 grid gap-10 sm:grid-cols-2 lg:grid-cols-3">
              {otherVideos.map((t) => <VideoTestimonialCard key={t.id} t={t} />)}
            </div>
          </div>
        </section>
      )}

      {quotes.length > 0 && (
        <section className="container-x py-16 lg:py-24">
          <h2 data-reveal className="section-title !text-3xl">Ce qu'ils en disent</h2>
          <div className="mt-10 columns-1 gap-6 sm:columns-2 lg:columns-3 [&>*]:mb-6 [&>*]:break-inside-avoid">
            {quotes.map((t) => <QuoteCard key={t.id} t={t} />)}
          </div>
        </section>
      )}

      <CtaBand title="Rejoignez nos clients satisfaits" subtitle="Un conseiller vous aide à choisir le véhicule adapté à votre site." phone={company.phone} />
      {ld.length > 0 && <JsonLd data={{ "@context": "https://schema.org", "@type": "ItemList", url: `${SITE_URL}/avis`, itemListElement: ld.map((item, i) => ({ "@type": "ListItem", position: i + 1, item })) }} />}
    </>
  );
}
