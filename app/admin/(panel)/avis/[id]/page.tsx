import Link from "next/link";
import { notFound } from "next/navigation";
import { DeleteButton, SubmitButton } from "@/components/admin/form-parts";
import { ImageInput } from "@/components/admin/image-input";
import { MediaPicker } from "@/components/admin/media-picker";
import { Card, Field, Notice, PageTitle, Select, TextArea, Toggle } from "@/components/admin/ui";
import { db } from "@/lib/db";
import { deleteTestimonial, saveTestimonial } from "../../../actions/testimonials";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string }> };

export default async function TestimonialEdit({ params, searchParams }: Props) {
  const { id } = await params;
  const t = id === "nouveau" ? null : await db.testimonial.findUnique({ where: { id } });
  if (id !== "nouveau" && !t) notFound();
  const vehicles = await db.vehicle.findMany({ where: { published: true }, orderBy: { name: "asc" }, select: { id: true, name: true } });
  return (
    <>
      <PageTitle title={t ? `Avis de ${t.name}` : "Nouvel avis client"} action={<Link href="/admin/avis" className="text-sm font-semibold text-brand-600">← Avis clients</Link>} />
      <Notice ok={(await searchParams).ok} />
      <form action={saveTestimonial.bind(null, t?.id ?? null)} className="grid gap-6 lg:grid-cols-3">
        <div className="min-w-0 space-y-6 lg:col-span-2">
          <Card title="Vidéo du témoignage">
            <MediaPicker initial={{ video: t?.video, poster: t?.poster, duration: t?.duration, vertical: t?.vertical, youtubeId: t?.youtubeId }} />
          </Card>
          <Card title="Client">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Nom affiché *" name="name" defaultValue={t?.name} required placeholder="Sophie M." hint="Prénom + initiale si le client préfère rester discret." />
              <Field label="Fonction" name="role" defaultValue={t?.role} placeholder="Directrice" />
              <Field label="Société / établissement" name="company" defaultValue={t?.company} placeholder="Camping Les Pins ★★★★" />
              <Field label="Ville / région" name="city" defaultValue={t?.city} placeholder="Landes (40)" />
            </div>
          </Card>
          <Card title="Avis">
            <div className="grid gap-4 sm:grid-cols-2">
              <Select label="Note" name="rating" defaultValue={t?.rating ? String(t.rating) : "5"} options={[{ value: "", label: "Sans note" }, ...[5, 4, 3, 2, 1].map((n) => ({ value: String(n), label: `${"★".repeat(n)} ${n}/5` }))]} />
              <Field label="Titre court" name="title" defaultValue={t?.title} placeholder="Un SAV vraiment réactif" />
              <TextArea className="sm:col-span-2" label="Témoignage écrit" name="quote" defaultValue={t?.quote} rows={6} hint="Les mots du client. Facultatif pour une vidéo (servira de résumé et de texte pour Google)." />
              <Select label="Véhicule concerné" name="vehicleId" defaultValue={t?.vehicleId ?? ""} options={[{ value: "", label: "— Aucun —" }, ...vehicles.map((v) => ({ value: v.id, label: v.name }))]} />
              <Field label="Date de l'avis" name="date" type="date" defaultValue={t?.date?.toISOString().slice(0, 10)} />
              <Field label="Source" name="source" defaultValue={t?.source} placeholder="Avis direct, Google, salon…" />
            </div>
          </Card>
          <Card title="Photo ou logo (facultatif)"><ImageInput name="photo" defaultValue={t?.photo ? [t.photo] : []} hint="Portrait du client ou logo de l'établissement, affiché avec l'avis écrit." /></Card>
        </div>
        <Card title="Publication" className="self-start">
          <div className="space-y-3">
            <Toggle label="Mettre à la une" name="featured" defaultChecked={t?.featured} hint="Affiché sur la page d'accueil et en tête de la page Avis." />
            <Toggle label="En ligne" name="published" defaultChecked={t?.published ?? true} />
            <Field label="Ordre d'affichage" name="position" type="number" defaultValue={t?.position} hint="Plus petit = affiché en premier." />
            <p className="text-xs text-ink/50">Publiez uniquement des avis réels, avec l'accord du client (droit à l'image pour les vidéos).</p>
            <SubmitButton />
          </div>
        </Card>
      </form>
      {t && <div className="mt-8 border-t border-ink/10 pt-6"><DeleteButton action={deleteTestimonial.bind(null, t.id)} label="Supprimer l'avis" /></div>}
    </>
  );
}
