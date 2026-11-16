"use client";

import { useRef, useState } from "react";
import { Play } from "lucide-react";
import { track } from "@/lib/track";
import { cn } from "@/lib/utils";
import { youtubeEmbed, youtubeThumb } from "@/lib/youtube";

/**
 * Lecteur de témoignage : affiche l'image d'aperçu, ne charge la vidéo (ou YouTube) qu'au clic.
 * Page plus rapide, et aucun cookie YouTube tant que le visiteur ne lance pas la vidéo.
 */
export function VideoPlay({ video, poster, youtubeId, vertical, label, className }: {
  video?: string | null; poster?: string | null; youtubeId?: string | null; vertical?: boolean; label: string; className?: string;
}) {
  const [playing, setPlaying] = useState(false);
  const ref = useRef<HTMLVideoElement>(null);
  const thumb = poster ?? (youtubeId ? youtubeThumb(youtubeId) : null);
  const start = () => {
    setPlaying(true);
    track("testimonial_play", { label, kind: youtubeId ? "youtube" : "video" });
  };
  return (
    <div className={cn("relative overflow-hidden rounded-3xl bg-ink", vertical ? "aspect-[9/16]" : "aspect-video", className)}>
      {playing ? (
        youtubeId ? (
          <iframe src={youtubeEmbed(youtubeId, true)} title={label} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen className="absolute inset-0 h-full w-full" />
        ) : (
          <video ref={ref} src={video ?? undefined} poster={poster ?? undefined} controls autoPlay playsInline preload="auto" className="absolute inset-0 h-full w-full bg-black object-contain" />
        )
      ) : (
        <button type="button" onClick={start} aria-label={`Lire la vidéo : ${label}`} className="group absolute inset-0 block h-full w-full">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {thumb && <img src={thumb} alt="" loading="lazy" className="h-full w-full object-cover transition duration-700 group-hover:scale-105" />}
          <span className="absolute inset-0 bg-gradient-to-t from-ink/70 via-ink/10 to-transparent" />
          <span className="absolute inset-0 m-auto grid h-16 w-16 place-items-center rounded-full bg-white/95 text-brand-600 shadow-xl transition group-hover:scale-110 group-hover:bg-brand-500 group-hover:text-white">
            <Play className="ml-1 h-7 w-7 fill-current" />
          </span>
        </button>
      )}
    </div>
  );
}
