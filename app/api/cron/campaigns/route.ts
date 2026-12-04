import { processBounces } from "@/lib/bounces";
import { processCampaigns } from "@/lib/campaign-sender";

export const dynamic = "force-dynamic";

/**
 * Déclenché chaque minute par le cron du VPS (voir README). Protégé par CRON_SECRET.
 * Envoie le lot de campagne de la minute, puis (toutes les 10 minutes) lit les avis de non-remise.
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return new Response("Unauthorized", { status: 401 });
  const campaigns = await processCampaigns();
  const bounces = await processBounces().catch((e) => ({ error: e instanceof Error ? e.message : String(e) }));
  return Response.json({ campaigns, bounces });
}
