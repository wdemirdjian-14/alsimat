import { cache } from "react";
import { db } from "./db";
import { SITE_URL } from "./site";
import { youtubeEmbed, youtubeThumb, youtubeWatch } from "./youtube";

const ORDER = [{ featured: "desc" as const }, { position: "asc" as const }, { date: { sort: "desc" as const, nulls: "last" as const } }, { createdAt: "desc" as const }];
const INCLUDE = { vehicle: { select: { name: true, slug: true } } };

export const getTestimonials = cache(() => db.testimonial.findMany({ where: { published: true }, orderBy: ORDER, include: INCLUDE }));
export type TestimonialItem = Awaited<ReturnType<typeof getTestimonials>>[number];

/** À la une (accueil) ; à défaut, les plus récents. */
export const getFeaturedTestimonials = cache(async (limit = 6) => {
  const featured = await db.testimonial.findMany({ where: { published: true, featured: true }, orderBy: ORDER, include: INCLUDE, take: limit });
  return featured;
});

export const getVehicleTestimonials = cache((vehicleId: string) =>
  db.testimonial.findMany({ where: { published: true, vehicleId }, orderBy: ORDER, include: INCLUDE, take: 6 }),
);

export const isVideo = (t: { video: string | null; youtubeId: string | null }) => !!(t.video || t.youtubeId);

export function ratingSummary(list: { rating: number | null }[]) {
  const r = list.map((t) => t.rating).filter((n): n is number => !!n);
  return r.length ? { average: Math.round((r.reduce((a, b) => a + b, 0) / r.length) * 10) / 10, count: r.length } : null;
}

/** Données structurées VideoObject (témoignages vidéo) pour Google Vidéos. */
export function videoJsonLd(t: TestimonialItem) {
  const name = `Témoignage de ${t.name}${t.company ? ` – ${t.company}` : ""}`;
  const description = t.quote ?? t.title ?? `${name} : avis client sur Alsimat${t.vehicle ? ` et le ${t.vehicle.name}` : ""}.`;
  const uploadDate = (t.date ?? t.createdAt).toISOString();
  if (t.video)
    return {
      "@type": "VideoObject", name, description, uploadDate,
      contentUrl: SITE_URL + t.video,
      thumbnailUrl: t.poster ? SITE_URL + t.poster : undefined,
      ...(t.duration ? { duration: `PT${Math.floor(t.duration / 60)}M${t.duration % 60}S` } : {}),
    };
  if (t.youtubeId)
    return { "@type": "VideoObject", name, description, uploadDate, embedUrl: youtubeEmbed(t.youtubeId), thumbnailUrl: youtubeThumb(t.youtubeId), url: youtubeWatch(t.youtubeId) };
  return null;
}
