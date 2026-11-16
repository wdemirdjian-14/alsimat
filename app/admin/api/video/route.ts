import { appendFile, stat } from "node:fs/promises";
import path from "node:path";
import { getAdmin } from "@/lib/auth";
import { CHUNK_SIZE, MAX_UPLOAD, QUALITIES, cleanTmp, getJob, startCompression, tmpPath, type Quality } from "@/lib/video";

export const dynamic = "force-dynamic";
const ID = /^[a-f0-9-]{36}$/;
const VIDEO_EXT = [".mp4", ".mov", ".m4v", ".webm", ".avi", ".mkv", ".3gp", ".mts", ".wmv"];
const json = (data: unknown, status = 200) => Response.json(data, { status, headers: { "Cache-Control": "no-store" } });

/** Suivi d'une compression : GET /admin/api/video?job=… */
export async function GET(req: Request) {
  if (!(await getAdmin())) return json({ error: "Non autorisé" }, 401);
  const job = getJob(new URL(req.url).searchParams.get("job") ?? "");
  return job ? json(job) : json({ status: "error", error: "Compression introuvable (serveur redémarré ?). Relancez l'envoi." }, 404);
}

/**
 * Envoi par morceaux de 8 Mo (reste sous la limite de taille de Nginx), puis lancement de la compression.
 *  POST ?upload=<uuid>&offset=<octets>  (corps : morceau brut)
 *  POST ?upload=<uuid>&finish=1         (corps JSON : name, quality, start, end)
 */
export async function POST(req: Request) {
  if (!(await getAdmin())) return json({ error: "Non autorisé" }, 401);
  const sp = new URL(req.url).searchParams;
  const upload = sp.get("upload") ?? "";
  if (!ID.test(upload)) return json({ error: "Identifiant d'envoi invalide." }, 400);
  const file = tmpPath(upload);
  const size = (await stat(file).catch(() => null))?.size ?? 0;

  if (sp.get("finish")) {
    const body = (await req.json().catch(() => ({}))) as { name?: string; quality?: string; start?: number; end?: number };
    if (!size) return json({ error: "Aucun fichier reçu." }, 400);
    if (!VIDEO_EXT.includes(path.extname(body.name ?? "").toLowerCase())) return json({ error: "Format non accepté : envoyez une vidéo (MP4, MOV, WebM…)." }, 400);
    const quality = (body.quality && body.quality in QUALITIES ? body.quality : "leger") as Quality;
    const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : undefined);
    const job = startCompression({ input: file, origSize: size, name: body.name ?? "temoignage", quality, start: num(body.start), end: num(body.end) });
    return json(job);
  }

  const offset = Number(sp.get("offset") ?? -1);
  if (offset === 0) await cleanTmp();
  if (offset !== size) return json({ error: "Morceau inattendu.", size }, 409);
  const chunk = Buffer.from(await req.arrayBuffer());
  if (!chunk.length || chunk.length > CHUNK_SIZE) return json({ error: "Morceau invalide." }, 400);
  if (size + chunk.length > MAX_UPLOAD) return json({ error: "Vidéo trop lourde (1,5 Go maximum)." }, 413);
  await appendFile(file, chunk);
  return json({ size: size + chunk.length });
}
