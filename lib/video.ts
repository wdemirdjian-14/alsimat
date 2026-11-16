import "server-only";
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdir, readdir, rm, stat, unlink } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { UPLOAD_DIR } from "./uploads";

/**
 * Compression des vidéos de témoignages : l'original (souvent 100 Mo+ depuis un téléphone) est envoyé
 * par morceaux, puis réencodé en MP4 H.264 léger, lisible partout (iPhone compris), avec image d'aperçu.
 */
export const CHUNK_SIZE = 8 * 1024 * 1024;
export const MAX_UPLOAD = 1536 * 1024 * 1024; // 1,5 Go
export const MAX_DURATION = 10 * 60;
const FFMPEG = process.env.FFMPEG_PATH || "ffmpeg";
const FFPROBE = process.env.FFPROBE_PATH || "ffprobe";
export const TMP_DIR = path.join(UPLOAD_DIR, "tmp");

export const QUALITIES = {
  leger: { label: "Léger · 720p (recommandé)", long: 1280, crf: 27, audio: "96k" },
  hd: { label: "HD · 1080p", long: 1920, crf: 24, audio: "128k" },
} as const;
export type Quality = keyof typeof QUALITIES;

export type VideoJob = {
  id: string;
  status: "processing" | "ready" | "error";
  progress: number;
  origSize: number;
  outSize?: number;
  duration?: number;
  width?: number;
  height?: number;
  vertical?: boolean;
  video?: string;
  poster?: string;
  error?: string;
  queued?: boolean;
};

const g = globalThis as unknown as { __videoJobs?: Map<string, VideoJob>; __videoQueue?: Promise<unknown>; __videoPending?: number };
const jobs = (g.__videoJobs ??= new Map());

export const getJob = (id: string) => jobs.get(id);
export const tmpPath = (uploadId: string) => path.join(TMP_DIR, `${uploadId}.part`);

function run(cmd: string, args: string[], onStdout?: (s: string) => void) {
  return new Promise<{ code: number; stdout: string; stderr: string }>((resolve, reject) => {
    // « nice » : la compression passe après les sites en ligne sur le serveur partagé.
    const p = spawn("nice", ["-n", "10", cmd, ...args], { stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "", stderr = "";
    p.stdout.on("data", (d) => { const s = String(d); stdout += s; onStdout?.(s); });
    p.stderr.on("data", (d) => { stderr = (stderr + String(d)).slice(-4000); });
    p.on("error", reject);
    p.on("close", (code) => resolve({ code: code ?? 1, stdout, stderr }));
  });
}

/** Durée et dimensions affichées (rotation des vidéos de téléphone prise en compte). */
export async function probe(file: string) {
  const { code, stdout } = await run(FFPROBE, ["-v", "error", "-print_format", "json", "-show_streams", "-show_format", file]);
  if (code !== 0) throw new Error("Fichier vidéo illisible.");
  const info = JSON.parse(stdout) as {
    format?: { duration?: string };
    streams?: { codec_type: string; width?: number; height?: number; tags?: { rotate?: string }; side_data_list?: { rotation?: number }[] }[];
  };
  const v = info.streams?.find((s) => s.codec_type === "video");
  if (!v?.width || !v.height) throw new Error("Aucune piste vidéo trouvée dans ce fichier.");
  const rot = Math.abs(Number(v.tags?.rotate ?? v.side_data_list?.find((d) => d.rotation != null)?.rotation ?? 0)) % 180;
  const [width, height] = rot === 90 ? [v.height, v.width] : [v.width, v.height];
  return { duration: Number(info.format?.duration ?? 0), width, height, hasAudio: !!info.streams?.some((s) => s.codec_type === "audio") };
}

/** Lance la compression (une seule à la fois pour ménager le serveur). */
export function startCompression(o: { input: string; origSize: number; name: string; quality: Quality; start?: number; end?: number }) {
  const id = randomBytes(9).toString("base64url");
  const job: VideoJob = { id, status: "processing", progress: 0, origSize: o.origSize, queued: (g.__videoPending ?? 0) > 0 };
  g.__videoPending = (g.__videoPending ?? 0) + 1;
  jobs.set(id, job);
  const task = async () => {
    job.queued = false;
    try {
      await compress(job, o);
    } catch (e) {
      job.status = "error";
      job.error = e instanceof Error ? e.message : "Échec de la compression.";
    } finally {
      await unlink(o.input).catch(() => {});
      g.__videoPending = Math.max(0, (g.__videoPending ?? 1) - 1);
      setTimeout(() => jobs.delete(id), 6 * 3600_000);
    }
  };
  g.__videoQueue = (g.__videoQueue ?? Promise.resolve()).then(task, task);
  return job;
}

async function compress(job: VideoJob, o: { input: string; name: string; quality: Quality; start?: number; end?: number }) {
  const meta = await probe(o.input);
  if (!meta.duration) throw new Error("Durée de la vidéo introuvable.");
  if (meta.duration > MAX_DURATION && !(o.end && o.end - (o.start ?? 0) <= MAX_DURATION))
    throw new Error("Vidéo trop longue (10 minutes maximum) : indiquez un début et une fin pour la couper.");
  const start = Math.max(0, o.start ?? 0);
  const end = o.end && o.end > start ? Math.min(o.end, meta.duration) : meta.duration;
  const target = end - start;
  const q = QUALITIES[o.quality] ?? QUALITIES.leger;

  const month = new Date().toISOString().slice(0, 7);
  const dir = path.join(UPLOAD_DIR, "public", "videos", month);
  await mkdir(dir, { recursive: true });
  const base = `${(o.name || "temoignage").normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\.[a-z0-9]+$/, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 50) || "temoignage"}-${randomBytes(3).toString("hex")}`;
  const out = path.join(dir, `${base}.mp4`);

  const scale = `scale='if(gte(iw,ih),min(${q.long},iw),-2)':'if(gte(iw,ih),-2,min(${q.long},ih))'`;
  const args = [
    "-hide_banner", "-y",
    ...(start ? ["-ss", String(start)] : []),
    "-i", o.input,
    "-t", target.toFixed(2),
    "-map", "0:v:0", "-map", "0:a:0?",
    "-vf", `${scale},format=yuv420p`,
    "-fpsmax", "30",
    "-c:v", "libx264", "-preset", "medium", "-crf", String(q.crf), "-profile:v", "high",
    "-c:a", "aac", "-b:a", q.audio, "-ac", "2",
    "-movflags", "+faststart",
    "-threads", "2",
    "-progress", "pipe:1", "-nostats",
    out,
  ];
  const res = await run(FFMPEG, args, (chunk) => {
    const m = [...chunk.matchAll(/out_time_us=(\d+)/g)].pop();
    if (m) job.progress = Math.min(99, Math.round((Number(m[1]) / 1e6 / target) * 100));
  });
  if (res.code !== 0) {
    await unlink(out).catch(() => {});
    console.error("[video] ffmpeg", res.stderr);
    throw new Error("La compression a échoué (format non pris en charge ?).");
  }

  // Image d'aperçu (affichée avant lecture), en WebP.
  const posterJpg = path.join(TMP_DIR, `${base}.jpg`);
  await run(FFMPEG, ["-hide_banner", "-y", "-ss", String(Math.min(1.5, target / 3)), "-i", out, "-frames:v", "1", "-q:v", "3", posterJpg]);
  let poster: string | undefined;
  try {
    const posterFile = path.join(dir, `${base}.webp`);
    await sharp(posterJpg).resize({ width: 1280, height: 1280, fit: "inside", withoutEnlargement: true }).webp({ quality: 78 }).toFile(posterFile);
    poster = `/uploads/videos/${month}/${base}.webp`;
  } catch {}
  await unlink(posterJpg).catch(() => {});

  const outMeta = await probe(out).catch(() => meta);
  job.outSize = (await stat(out)).size;
  job.duration = Math.round(target);
  job.width = outMeta.width;
  job.height = outMeta.height;
  job.vertical = outMeta.height > outMeta.width;
  job.video = `/uploads/videos/${month}/${base}.mp4`;
  job.poster = poster;
  job.progress = 100;
  job.status = "ready";
}

/** Supprime les envois interrompus de plus de 24 h. */
export async function cleanTmp() {
  await mkdir(TMP_DIR, { recursive: true });
  for (const f of await readdir(TMP_DIR)) {
    const p = path.join(TMP_DIR, f);
    const s = await stat(p).catch(() => null);
    if (s && Date.now() - s.mtimeMs > 24 * 3600_000) await rm(p, { force: true });
  }
}

/** Supprime une vidéo importée (et son aperçu) quand elle est remplacée ou que l'avis est supprimé. */
export async function deleteUploadedVideo(url?: string | null) {
  if (!url || !/^\/uploads\/videos\/\d{4}-\d{2}\/[a-z0-9-]+\.(mp4|webp)$/.test(url)) return;
  const file = path.join(UPLOAD_DIR, "public", url.replace(/^\/uploads\//, ""));
  await unlink(file).catch(() => {});
}
