/** Extrait l'identifiant d'une vidéo YouTube depuis toutes les formes de lien courantes. */
export function youtubeId(input?: string | null) {
  const s = (input ?? "").trim();
  if (/^[\w-]{11}$/.test(s)) return s;
  const m = s.match(/(?:youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/|v\/)|youtu\.be\/)([\w-]{11})/i);
  return m?.[1] ?? null;
}
export const isShortsUrl = (input?: string | null) => /youtube\.com\/shorts\//i.test(input ?? "");
export const youtubeThumb = (id: string) => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
export const youtubeWatch = (id: string) => `https://www.youtube.com/watch?v=${id}`;
export const youtubeEmbed = (id: string, autoplay = false) => `https://www.youtube-nocookie.com/embed/${id}?rel=0&modestbranding=1&playsinline=1${autoplay ? "&autoplay=1" : ""}`;
