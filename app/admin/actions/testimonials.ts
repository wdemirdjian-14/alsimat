"use server";

import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { deleteUploadedVideo } from "@/lib/video";
import { isShortsUrl, youtubeId } from "@/lib/youtube";
import { bool, int, refreshSite, str } from "./helpers";

export async function saveTestimonial(id: string | null, fd: FormData) {
  await requireAdmin();
  const name = str(fd, "name");
  if (!name) throw new Error("Le nom est obligatoire.");
  const media = str(fd, "media") ?? "aucune";
  const ytUrl = str(fd, "youtube");
  const yt = media === "youtube" ? youtubeId(ytUrl) : null;
  if (media === "youtube" && !yt) throw new Error("Lien YouTube non reconnu.");
  const video = media === "video" ? str(fd, "video") : null;
  if (video && !/^\/uploads\/videos\//.test(video)) throw new Error("Vidéo invalide.");
  const quote = str(fd, "quote");
  if (!quote && !video && !yt) throw new Error("Ajoutez un témoignage écrit, une vidéo ou un lien YouTube.");
  const rating = int(fd, "rating");
  const date = str(fd, "date");
  const data = {
    name, role: str(fd, "role"), company: str(fd, "company"), city: str(fd, "city"), title: str(fd, "title"), quote,
    rating: rating >= 1 && rating <= 5 ? rating : null,
    video, poster: video ? str(fd, "poster") : null, duration: video ? int(fd, "duration") || null : null,
    youtubeId: yt,
    vertical: video ? fd.get("vertical") === "1" : yt ? isShortsUrl(ytUrl) || bool(fd, "ytVertical") : false,
    photo: str(fd, "photo"), source: str(fd, "source"), date: date ? new Date(date) : null,
    vehicleId: str(fd, "vehicleId"),
    featured: bool(fd, "featured"), published: bool(fd, "published"), position: int(fd, "position"),
  };
  const before = id ? await db.testimonial.findUnique({ where: { id } }) : null;
  const saved = id ? await db.testimonial.update({ where: { id }, data }) : await db.testimonial.create({ data });
  // Vidéo remplacée ou retirée : on libère la place sur le serveur.
  if (before?.video && before.video !== saved.video) await deleteUploadedVideo(before.video);
  if (before?.poster && before.poster !== saved.poster) await deleteUploadedVideo(before.poster);
  refreshSite();
  redirect(`/admin/avis/${saved.id}?ok=1`);
}

export async function deleteTestimonial(id: string) {
  await requireAdmin();
  const t = await db.testimonial.delete({ where: { id } });
  await deleteUploadedVideo(t.video);
  await deleteUploadedVideo(t.poster);
  refreshSite();
  redirect("/admin/avis?ok=1");
}

export async function toggleTestimonial(id: string, field: "featured" | "published") {
  await requireAdmin();
  const t = await db.testimonial.findUniqueOrThrow({ where: { id } });
  await db.testimonial.update({ where: { id }, data: { [field]: !t[field] } });
  refreshSite();
  redirect("/admin/avis");
}
