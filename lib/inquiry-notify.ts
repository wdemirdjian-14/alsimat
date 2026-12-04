import "server-only";
import type { Inquiry } from "@prisma/client";
import { acknowledgementEmail, teamNotificationEmail, teamRecipients } from "./inquiry-emails";
import { sendRichMail } from "./mail";
import { notifyAdmins } from "./push";
import { getCompany } from "./settings";

/** Prévient l'équipe (e-mail + notification) et accuse réception au client. Ne bloque jamais la demande. */
export async function notifyNewInquiry(q: Inquiry, pushTitle?: string) {
  const company = await getCompany();
  const team = teamNotificationEmail(q, company);
  const ack = acknowledgementEmail(q, company);
  await Promise.allSettled([
    sendRichMail({ to: teamRecipients(company).join(", "), replyTo: q.email, fromName: "Site Alsimat", ...team }),
    sendRichMail({ to: q.email, replyTo: company.email, fromName: "Alsimat", ...ack }),
    notifyAdmins("demandes", {
      title: pushTitle ?? `${q.type === "sav" ? "🔧 SAV" : q.type === "devis" ? "📋 Devis" : "✉️ Message"} · ${q.firstName} ${q.lastName}`,
      body: [q.company, q.vehicleRef, q.message?.slice(0, 90)].filter(Boolean).join(" · ") || q.email,
      url: `/admin/demandes/${q.id}`,
      tag: `demande-${q.id}`,
    }),
  ]).then((r) => r.forEach((x) => x.status === "rejected" && console.error("[mail/push] envoi impossible", x.reason)));
}
