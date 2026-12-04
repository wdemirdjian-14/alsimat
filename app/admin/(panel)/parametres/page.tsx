import { SubmitButton } from "@/components/admin/form-parts";
import { SendingSettings } from "@/components/admin/sending-settings";
import { Card, Field, Notice, PageTitle, Toggle } from "@/components/admin/ui";
import { getSetting } from "@/lib/settings";
import { saveSettings } from "../../actions/content";

export const metadata = { title: "Paramètres" };

const LABELS: Record<string, string> = {
  name: "Nom commercial", legalName: "Raison sociale", tagline: "Accroche", phone: "Téléphone", email: "E-mail de contact",
  street: "Adresse (rue)", postalCode: "Code postal", city: "Ville", region: "Région", hours: "Horaires",
  serviceArea: "Zone d'intervention", siret: "SIRET", director: "Directeur de la publication",
  linkedin: "Page LinkedIn (URL)", facebook: "Page Facebook (URL)", instagram: "Compte Instagram (URL)",
  notifyEmails: "Notifications des demandes : e-mails supplémentaires (séparés par des virgules)",
};

export default async function SettingsAdmin({ searchParams }: { searchParams: Promise<{ ok?: string; bounceErr?: string }> }) {
  const sp = await searchParams;
  const [visibility, company] = await Promise.all([getSetting("visibility"), getSetting("company")]);
  return (
    <>
      <PageTitle title="Paramètres" />
      <Notice ok={sp.ok} />
      {sp.bounceErr && <p className="mb-6 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">Lecture de la boîte mail impossible : {sp.bounceErr}</p>}
      <form action={saveSettings} className="space-y-8">
        <Card title="Rubriques du site">
          <p className="mb-4 text-sm text-ink/55">Une rubrique activée n'apparaît que si elle contient au moins un élément en ligne.</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <Toggle label="Occasion" name="v_occasion" defaultChecked={visibility.occasion} />
            <Toggle label="Promotions" name="v_promotions" defaultChecked={visibility.promotions} />
            <Toggle label="Réalisations" name="v_realisations" defaultChecked={visibility.realisations} />
            <Toggle label="Conseils (blog)" name="v_conseils" defaultChecked={visibility.conseils} />
          </div>
        </Card>
        <Card title="Entreprise">
          <p className="mb-4 text-sm text-ink/55">
            Ces informations alimentent l'en-tête, le pied de page, les mentions légales et la fiche « entreprise » lue par Google.
            <strong className="text-ink"> Renseignez l'adresse complète : c'est essentiel pour le référencement local.</strong>
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            {Object.entries(company).map(([k, v]) => <Field key={k} label={LABELS[k] ?? k} name={`c_${k}`} defaultValue={v} />)}
          </div>
        </Card>
        <SubmitButton />
      </form>
      <div id="envoi" className="mt-8 scroll-mt-24">
        <Card title="Envoi des e-mails : rythme, chauffe et adresses invalides">
          <SendingSettings back="/admin/parametres" />
        </Card>
      </div>
    </>
  );
}
