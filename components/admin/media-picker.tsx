"use client";

import { useEffect, useRef, useState } from "react";
import { CheckCircle2, Film, Link2, Loader2, Scissors, Upload, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { youtubeId, youtubeThumb } from "@/lib/youtube";

const CHUNK = 8 * 1024 * 1024;
const mo = (n: number) => (n >= 1024 ** 3 ? `${(n / 1024 ** 3).toFixed(2)} Go` : `${(n / 1024 ** 2).toFixed(1)} Mo`);
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;
/** « 1:30 », « 90 » ou « 1m30 » → secondes */
const toSec = (v: string) => {
  const t = v.trim();
  if (!t) return undefined;
  const m = t.match(/^(?:(\d+)[:m])?(\d+(?:[.,]\d+)?)s?$/);
  return m ? Number(m[1] ?? 0) * 60 + Number(m[2].replace(",", ".")) : undefined;
};

type Media = "aucune" | "video" | "youtube";
type Job = { id: string; status: "processing" | "ready" | "error"; progress: number; origSize: number; outSize?: number; duration?: number; vertical?: boolean; video?: string; poster?: string; error?: string; queued?: boolean };
type Initial = { video?: string | null; poster?: string | null; duration?: number | null; vertical?: boolean; youtubeId?: string | null };

/**
 * Média d'un témoignage : vidéo importée (envoyée par morceaux puis compressée sur le serveur) ou lien YouTube.
 * Remplit les champs cachés lus par l'action d'enregistrement.
 */
export function MediaPicker({ initial }: { initial: Initial }) {
  const [media, setMedia] = useState<Media>(initial.video ? "video" : initial.youtubeId ? "youtube" : "aucune");
  const [video, setVideo] = useState({ url: initial.video ?? "", poster: initial.poster ?? "", duration: initial.duration ?? 0, vertical: !!initial.vertical });
  const [yt, setYt] = useState(initial.youtubeId ? `https://www.youtube.com/watch?v=${initial.youtubeId}` : "");
  const [file, setFile] = useState<File | null>(null);
  const [srcDuration, setSrcDuration] = useState(0);
  const [quality, setQuality] = useState("leger");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [phase, setPhase] = useState<"idle" | "upload" | "compress" | "done" | "error">("idle");
  const [pct, setPct] = useState(0);
  const [job, setJob] = useState<Job | null>(null);
  const [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const cancelled = useRef(false);
  const busy = phase === "upload" || phase === "compress";
  const id = youtubeId(yt);

  // Empêche de quitter la page pendant l'envoi.
  useEffect(() => {
    if (!busy) return;
    const h = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [busy]);

  // Pas d'enregistrement du formulaire tant que la vidéo n'est pas prête.
  useEffect(() => {
    const form = root.current?.closest("form");
    if (!form) return;
    const h = (e: SubmitEvent) => {
      if (busy || (media === "video" && file && phase !== "done")) {
        e.preventDefault();
        e.stopImmediatePropagation();
        alert(busy ? "La vidéo est en cours d'envoi ou de compression : attendez qu'elle soit prête." : "Cliquez d'abord sur « Envoyer et compresser » pour la vidéo choisie.");
      }
    };
    form.addEventListener("submit", h, true);
    return () => form.removeEventListener("submit", h, true);
  }, [busy, media, file, phase]);

  const pick = (f?: File) => {
    if (!f) return;
    setFile(f); setError(""); setPhase("idle"); setJob(null); setSrcDuration(0);
    // Durée lue localement (si le navigateur sait décoder le format).
    const url = URL.createObjectURL(f);
    const v = document.createElement("video");
    v.preload = "metadata";
    v.onloadedmetadata = () => { setSrcDuration(v.duration || 0); URL.revokeObjectURL(url); };
    v.onerror = () => URL.revokeObjectURL(url);
    v.src = url;
  };

  const send = async () => {
    if (!file) return;
    cancelled.current = false;
    setError(""); setPhase("upload"); setPct(0);
    const upload = crypto.randomUUID();
    try {
      for (let offset = 0; offset < file.size; ) {
        if (cancelled.current) throw new Error("Envoi annulé.");
        const part = file.slice(offset, offset + CHUNK);
        let res: Response | null = null;
        for (let attempt = 0; attempt < 4; attempt++) {
          res = await fetch(`/admin/api/video?upload=${upload}&offset=${offset}`, { method: "POST", body: part, headers: { "Content-Type": "application/octet-stream" } }).catch(() => null);
          if (res?.ok || res?.status === 409 || res?.status === 413 || res?.status === 401) break;
          await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
        }
        const data = res ? await res.json().catch(() => ({})) : {};
        if (res?.status === 409 && typeof data.size === "number") { offset = data.size; continue; }
        if (!res?.ok) throw new Error(data.error ?? "Connexion interrompue pendant l'envoi.");
        offset = data.size;
        setPct(Math.round((offset / file.size) * 100));
      }
      const r = await fetch(`/admin/api/video?upload=${upload}&finish=1`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: file.name, quality, start: toSec(start), end: toSec(end) }),
      });
      let j: Job = await r.json();
      if (!r.ok) throw new Error((j as unknown as { error?: string }).error ?? "Compression impossible.");
      setPhase("compress"); setJob(j);
      while (j.status === "processing") {
        await new Promise((res) => setTimeout(res, 1500));
        const s = await fetch(`/admin/api/video?job=${j.id}`, { cache: "no-store" });
        j = await s.json();
        setJob(j);
      }
      if (j.status !== "ready" || !j.video) throw new Error(j.error ?? "La compression a échoué.");
      setVideo({ url: j.video, poster: j.poster ?? "", duration: j.duration ?? 0, vertical: !!j.vertical });
      setPhase("done"); setFile(null);
      if (input.current) input.current.value = "";
    } catch (e) {
      setPhase("error");
      setError(e instanceof Error ? e.message : "Erreur pendant l'envoi.");
    }
  };

  const tab = (k: Media, label: string, Icon: typeof Film) => (
    <button type="button" onClick={() => !busy && setMedia(k)} aria-pressed={media === k}
      className={cn("flex flex-1 items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold transition", media === k ? "bg-ink text-white" : "text-ink/60 hover:bg-sand")}>
      <Icon className="h-4 w-4" /> {label}
    </button>
  );

  return (
    <div ref={root}>
      <input type="hidden" name="media" value={media} />
      <input type="hidden" name="video" value={media === "video" ? video.url : ""} />
      <input type="hidden" name="poster" value={media === "video" ? video.poster : ""} />
      <input type="hidden" name="duration" value={media === "video" ? String(video.duration || "") : ""} />
      <input type="hidden" name="vertical" value={video.vertical ? "1" : ""} />

      <div className="mb-4 flex gap-1 rounded-2xl bg-sand/60 p-1 ring-1 ring-ink/10">
        {tab("aucune", "Texte", X)}
        {tab("video", "Vidéo", Film)}
        {tab("youtube", "YouTube", Link2)}
      </div>

      {media === "video" && (
        <div className="space-y-4">
          {video.url && phase !== "upload" && phase !== "compress" && (
            <div className="space-y-2">
              <video src={video.url} poster={video.poster || undefined} controls playsInline preload="metadata"
                className={cn("w-full rounded-xl bg-black", video.vertical ? "mx-auto max-h-[28rem] w-auto" : "aspect-video")} />
              <p className="flex flex-wrap items-center gap-2 text-sm text-ink/60">
                <CheckCircle2 className="h-4 w-4 text-brand-600" /> Vidéo prête{video.duration ? ` · ${mmss(video.duration)}` : ""}{video.vertical ? " · format portrait" : ""}
                {job?.outSize && <span className="rounded-full bg-brand-50 px-2 py-0.5 text-xs font-semibold text-brand-700">{mo(job.origSize)} → {mo(job.outSize)} (−{Math.max(0, Math.round((1 - job.outSize / job.origSize) * 100))} %)</span>}
              </p>
              <button type="button" onClick={() => setVideo({ url: "", poster: "", duration: 0, vertical: false })} className="text-xs font-semibold text-red-600">Retirer cette vidéo</button>
            </div>
          )}

          {(!video.url || file) && (
            <div className="rounded-2xl border-2 border-dashed border-ink/15 p-4">
              <input ref={input} type="file" accept="video/*,.mov,.mp4,.m4v,.webm,.avi,.mkv,.3gp,.mts" className="hidden" onChange={(e) => pick(e.target.files?.[0])} />
              {!file ? (
                <button type="button" onClick={() => input.current?.click()} className="flex w-full flex-col items-center gap-2 py-6 text-sm text-ink/60">
                  <Upload className="h-7 w-7 text-brand-500" />
                  <span className="font-semibold text-ink">Choisir une vidéo</span>
                  <span className="text-xs">Depuis le téléphone ou l'ordinateur · MP4, MOV, WebM… jusqu'à 1,5 Go · compressée automatiquement</span>
                </button>
              ) : (
                <div className="space-y-4">
                  <div className="flex items-center gap-3 text-sm">
                    <Film className="h-5 w-5 shrink-0 text-brand-500" />
                    <span className="min-w-0 flex-1 truncate font-medium">{file.name}</span>
                    <span className="text-ink/50">{mo(file.size)}{srcDuration ? ` · ${mmss(srcDuration)}` : ""}</span>
                    {!busy && <button type="button" onClick={() => setFile(null)} aria-label="Retirer" className="text-red-600"><X className="h-4 w-4" /></button>}
                  </div>
                  {!busy && phase !== "done" && (
                    <>
                      <div className="grid gap-3 sm:grid-cols-3">
                        <label className="block sm:col-span-3"><span className="label">Compression</span>
                          <select value={quality} onChange={(e) => setQuality(e.target.value)} className="field !py-2">
                            <option value="leger">Légère · 720p — idéale pour le site et les mobiles (recommandé)</option>
                            <option value="hd">HD · 1080p — plus nette, environ 2× plus lourde</option>
                          </select>
                        </label>
                        <label className="block"><span className="label flex items-center gap-1"><Scissors className="h-3.5 w-3.5" /> Début</span><input value={start} onChange={(e) => setStart(e.target.value)} placeholder="0:00" className="field !py-2" /></label>
                        <label className="block"><span className="label">Fin</span><input value={end} onChange={(e) => setEnd(e.target.value)} placeholder={srcDuration ? mmss(srcDuration) : "fin"} className="field !py-2" /></label>
                        <p className="self-end pb-2 text-xs text-ink/50">Facultatif : coupez le début ou la fin (ex. 0:05 → 1:20).</p>
                      </div>
                      {srcDuration > 180 && !end && <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800">Vidéo de {mmss(srcDuration)} : un témoignage de 30 s à 2 min est plus regardé jusqu'au bout. Pensez à la couper.</p>}
                      <button type="button" onClick={send} className="btn-primary w-full !py-3 sm:w-auto"><Upload className="h-4 w-4" /> Envoyer et compresser</button>
                    </>
                  )}
                </div>
              )}
            </div>
          )}

          {busy && (
            <div className="space-y-2 rounded-2xl bg-sand p-4">
              <p className="flex items-center gap-2 text-sm font-semibold">
                <Loader2 className="h-4 w-4 animate-spin text-brand-600" />
                {phase === "upload" ? `Envoi… ${pct} %` : job?.queued ? "En attente (une autre vidéo est en cours de compression)…" : `Compression… ${job?.progress ?? 0} %`}
              </p>
              <div className="h-2 overflow-hidden rounded-full bg-white">
                <div className="h-full rounded-full bg-brand-500 transition-all" style={{ width: `${phase === "upload" ? pct : job?.progress ?? 0}%` }} />
              </div>
              <p className="text-xs text-ink/55">{phase === "upload" ? "Gardez cette page ouverte pendant l'envoi." : "Le serveur réduit la taille de la vidéo (H.264, lisible partout). Cela peut prendre quelques minutes pour une longue vidéo."}</p>
              {phase === "upload" && <button type="button" onClick={() => { cancelled.current = true; }} className="text-xs font-semibold text-red-600">Annuler</button>}
            </div>
          )}
          {error && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
          {busy && <p className="text-xs text-amber-700">Attendez la fin de la compression avant d'enregistrer.</p>}
        </div>
      )}

      {media === "youtube" && (
        <div className="space-y-3">
          <label className="block"><span className="label">Lien de la vidéo YouTube</span>
            <input name="youtube" value={yt} onChange={(e) => setYt(e.target.value)} placeholder="https://www.youtube.com/watch?v=… ou https://youtu.be/… ou /shorts/…" className="field" />
          </label>
          {yt && !id && <p className="text-sm text-red-600">Lien non reconnu.</p>}
          {id && (
            <div className="flex flex-wrap items-start gap-4">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={youtubeThumb(id)} alt="" className="w-56 rounded-xl" />
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="ytVertical" defaultChecked={initial.vertical && !!initial.youtubeId} className="h-4 w-4 accent-brand-500" /> Format portrait (Short)</label>
            </div>
          )}
          <p className="text-xs text-ink/50">Lecture via youtube-nocookie.com, chargée seulement au clic du visiteur (respect du RGPD et page plus rapide).</p>
        </div>
      )}
      {media === "aucune" && <p className="text-sm text-ink/55">Avis écrit uniquement. Vous pourrez ajouter une vidéo plus tard.</p>}
    </div>
  );
}
