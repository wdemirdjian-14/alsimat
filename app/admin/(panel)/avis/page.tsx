import Link from "next/link";
import { Eye, EyeOff, Film, MessageSquareQuote, PlayCircle, Star } from "lucide-react";
import { Badge, Empty, NewButton, Notice, PageTitle } from "@/components/admin/ui";
import { db } from "@/lib/db";
import { cn } from "@/lib/utils";
import { youtubeThumb } from "@/lib/youtube";
import { toggleTestimonial } from "../../actions/testimonials";

export const metadata = { title: "Avis clients" };

export default async function TestimonialsAdmin({ searchParams }: { searchParams: Promise<{ ok?: string; type?: string }> }) {
  const { ok, type } = await searchParams;
  const all = await db.testimonial.findMany({ orderBy: [{ featured: "desc" }, { position: "asc" }, { createdAt: "desc" }], include: { vehicle: { select: { name: true } } } });
  const kind = (t: (typeof all)[number]) => (t.video ? "video" : t.youtubeId ? "youtube" : "texte");
  const list = type ? all.filter((t) => kind(t) === type) : all;
  const counts = { video: all.filter((t) => t.video).length, youtube: all.filter((t) => t.youtubeId).length, texte: all.filter((t) => kind(t) === "texte").length };
  const chip = (k: string | undefined, label: string) => (
    <Link href={k ? `/admin/avis?type=${k}` : "/admin/avis"} className={cn("shrink-0 rounded-full px-3 py-1.5 text-sm font-medium", type === k ? "bg-ink text-white" : "bg-white text-ink/70 ring-1 ring-ink/10")}>{label}</Link>
  );
  return (
    <>
      <PageTitle title="Avis clients" subtitle="Avis écrits et témoignages vidéo. « À la une » : affichés sur l'accueil et en tête de la page Avis." action={<NewButton href="/admin/avis/nouveau" label="Nouvel avis" />} />
      <Notice ok={ok} />
      <div className="-mx-4 mb-6 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        {chip(undefined, `Tous ${all.length}`)}
        {chip("video", `Vidéos ${counts.video}`)}
        {chip("youtube", `YouTube ${counts.youtube}`)}
        {chip("texte", `Écrits ${counts.texte}`)}
      </div>
      {!list.length ? (
        <Empty>Aucun avis pour le moment. Ajoutez un avis écrit, importez une vidéo (compressée automatiquement) ou collez un lien YouTube.</Empty>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {list.map((t) => {
            const thumb = t.poster ?? (t.youtubeId ? youtubeThumb(t.youtubeId) : t.photo);
            return (
              <li key={t.id} className={cn("flex flex-col overflow-hidden rounded-2xl border bg-white", t.featured ? "border-amber-300 ring-2 ring-amber-200" : "border-ink/10", !t.published && "opacity-60")}>
                <Link href={`/admin/avis/${t.id}`} className="block">
                  <div className="relative aspect-video bg-ink/5">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {thumb ? <img src={thumb} alt="" className="h-full w-full object-cover" /> : <MessageSquareQuote className="absolute inset-0 m-auto h-10 w-10 text-ink/20" />}
                    {(t.video || t.youtubeId) && <PlayCircle className="absolute inset-0 m-auto h-12 w-12 text-white drop-shadow-lg" />}
                    <span className="absolute top-2 left-2"><Badge tone={t.video ? "green" : t.youtubeId ? "red" : "neutral"}>{t.video ? <><Film className="mr-1 inline h-3 w-3" />Vidéo</> : t.youtubeId ? "YouTube" : "Écrit"}</Badge></span>
                  </div>
                  <div className="p-4">
                    <p className="font-semibold">{t.name}</p>
                    <p className="text-xs text-ink/55">{[t.role, t.company, t.city].filter(Boolean).join(" · ") || "—"}</p>
                    {t.rating && <p className="mt-1 text-sm text-amber-500" aria-label={`${t.rating} sur 5`}>{"★".repeat(t.rating)}<span className="text-ink/15">{"★".repeat(5 - t.rating)}</span></p>}
                    {(t.title || t.quote) && <p className="mt-2 line-clamp-2 text-sm text-ink/70">{t.title ?? t.quote}</p>}
                    {t.vehicle && <p className="mt-2 text-xs text-brand-700">{t.vehicle.name}</p>}
                  </div>
                </Link>
                <div className="mt-auto flex border-t border-ink/5 text-xs font-semibold">
                  <form action={toggleTestimonial.bind(null, t.id, "featured")} className="flex-1">
                    <button className={cn("flex w-full items-center justify-center gap-1.5 py-3", t.featured ? "text-amber-600" : "text-ink/50 hover:text-ink")}>
                      <Star className={cn("h-4 w-4", t.featured && "fill-current")} /> {t.featured ? "À la une" : "Mettre à la une"}
                    </button>
                  </form>
                  <form action={toggleTestimonial.bind(null, t.id, "published")} className="flex-1 border-l border-ink/5">
                    <button className={cn("flex w-full items-center justify-center gap-1.5 py-3", t.published ? "text-brand-700" : "text-ink/50")}>
                      {t.published ? <><Eye className="h-4 w-4" /> En ligne</> : <><EyeOff className="h-4 w-4" /> Masqué</>}
                    </button>
                  </form>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
