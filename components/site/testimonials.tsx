import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Quote } from "lucide-react";
import { isVideo, type TestimonialItem } from "@/lib/testimonials";
import { cn } from "@/lib/utils";
import { VideoPlay } from "./video-play";

export function Stars({ value, className }: { value: number; className?: string }) {
  return (
    <span className={cn("inline-flex text-amber-400", className)} role="img" aria-label={`Note : ${value} sur 5`}>
      {Array.from({ length: 5 }, (_, i) => <span key={i} className={i < Math.round(value) ? "" : "text-ink/15"}>★</span>)}
    </span>
  );
}

const who = (t: TestimonialItem) => [t.role, t.company].filter(Boolean).join(" · ");

/** Témoignage vidéo : lecteur + légende. */
export function VideoTestimonialCard({ t, big }: { t: TestimonialItem; big?: boolean }) {
  return (
    <figure data-reveal className="flex h-full flex-col">
      <VideoPlay video={t.video} poster={t.poster} youtubeId={t.youtubeId} vertical={t.vertical} label={`Témoignage de ${t.name}`}
        className={cn(t.vertical && (big ? "mx-auto w-full max-w-sm" : "mx-auto w-full max-w-[15rem]"))} />
      <figcaption className="mt-4">
        {t.rating && <Stars value={t.rating} className="text-sm" />}
        {t.title && <p className={cn("font-display font-bold text-ink", big ? "mt-1 text-2xl" : "mt-1 text-lg")}>« {t.title} »</p>}
        {big && t.quote && <p className="mt-2 line-clamp-4 text-ink-soft">{t.quote}</p>}
        <p className="mt-2 text-sm"><span className="font-semibold text-ink">{t.name}</span>{who(t) && <span className="text-ink/55"> · {who(t)}</span>}{t.city && <span className="text-ink/45"> · {t.city}</span>}</p>
        {t.vehicle && <Link href={`/vehicules/${t.vehicle.slug}`} className="mt-1 inline-flex items-center gap-1 text-sm font-semibold text-brand-600 hover:underline">{t.vehicle.name} <ArrowRight className="h-3.5 w-3.5" /></Link>}
      </figcaption>
    </figure>
  );
}

/** Avis écrit. */
export function QuoteCard({ t, className }: { t: TestimonialItem; className?: string }) {
  return (
    <figure data-reveal className={cn("flex h-full flex-col rounded-3xl border border-ink/5 bg-white p-6 shadow-sm sm:p-7", className)}>
      <div className="flex items-center justify-between gap-3">
        {t.rating ? <Stars value={t.rating} /> : <span />}
        <Quote className="h-7 w-7 text-brand-200" aria-hidden />
      </div>
      {t.title && <p className="mt-3 font-display text-lg font-bold text-ink">{t.title}</p>}
      {t.quote && <blockquote className="mt-2 flex-1 whitespace-pre-line text-ink-soft">{t.quote}</blockquote>}
      <figcaption className="mt-5 flex items-center gap-3 border-t border-ink/5 pt-4">
        {t.photo ? (
          <Image src={t.photo} alt="" width={44} height={44} className="h-11 w-11 shrink-0 rounded-full object-cover" />
        ) : (
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-brand-50 font-display font-bold text-brand-700">{t.name.slice(0, 1).toUpperCase()}</span>
        )}
        <span className="min-w-0 text-sm">
          <span className="block font-semibold text-ink">{t.name}</span>
          <span className="block truncate text-ink/55">{[who(t), t.city].filter(Boolean).join(" · ")}</span>
          {t.vehicle && <Link href={`/vehicules/${t.vehicle.slug}`} className="block truncate font-medium text-brand-600 hover:underline">{t.vehicle.name}</Link>}
        </span>
      </figcaption>
    </figure>
  );
}

/** Bloc « Ils nous font confiance » (accueil, fiches véhicules). */
export function TestimonialsBand({ items, title, eyebrow = "Avis clients", more = true, tone = "white" }: {
  items: TestimonialItem[]; title: string; eyebrow?: string; more?: boolean; tone?: "white" | "sand";
}) {
  if (!items.length) return null;
  const videos = items.filter(isVideo);
  const quotes = items.filter((t) => !isVideo(t));
  return (
    <section className={cn("py-20 lg:py-28", tone === "sand" && "bg-sand")}>
      <div className="container-x">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div data-reveal>
            <p className="eyebrow">{eyebrow}</p>
            <h2 className="section-title mt-3">{title}</h2>
          </div>
          {more && <Link href="/avis" className="btn-ghost self-start text-ink sm:self-auto">Tous les avis <ArrowRight className="h-4 w-4" aria-hidden /></Link>}
        </div>
        {videos.length > 0 && (
          <div className={cn("mt-10 grid gap-8", videos.length === 1 ? "lg:grid-cols-1" : videos.length === 2 ? "sm:grid-cols-2" : "sm:grid-cols-2 lg:grid-cols-3")}>
            {videos.slice(0, 3).map((t) => <VideoTestimonialCard key={t.id} t={t} big={videos.length === 1} />)}
          </div>
        )}
        {quotes.length > 0 && (
          <div className="scrollbar-none -mx-4 mt-10 flex snap-x snap-mandatory gap-5 overflow-x-auto scroll-px-4 px-4 pb-4 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 lg:grid-cols-3">
            {quotes.slice(0, 6).map((t) => <QuoteCard key={t.id} t={t} className="w-[85%] shrink-0 snap-start sm:w-auto" />)}
          </div>
        )}
      </div>
    </section>
  );
}
