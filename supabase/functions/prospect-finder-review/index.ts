// prospect-finder-review: records the owner's review decision and their own follow-up stage for
// a suggested business. WRITTEN, NOT DEPLOYED.
//
// Hidden and off by default: answers 404 unless the secret PROSPECT_FINDER is exactly "on".
// It only records what the owner decided or did. It never sends a message, places a call or
// contacts the business in any way.
//
// Founding-client sign-in is NOT decided. Until it is, a request must carry the header
// x-pf-client-key matching the secret PROSPECT_FINDER_CLIENT_KEY; without that secret set, every
// request is refused. Replace this with proper sign-in and row-level security policies.
//
// Secrets (Alaa's login): SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, PROSPECT_FINDER,
// PROSPECT_FINDER_CLIENT_KEY, optional ALLOWED_ORIGINS. Needs migration 20261215120000_prospect_finder.sql.

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { withCors } from "../_shared/cors.ts";
import { clean, database, json } from "../_shared/pf-http.ts";
import { readSettings, PIPELINE_STAGES } from "../_shared/prospect-finder/settings.ts";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Compares the client key without leaking its length or content through timing.
function sameKey(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

Deno.serve(withCors(async (request: Request) => {
  const settings = readSettings({ PROSPECT_FINDER: Deno.env.get("PROSPECT_FINDER") });
  if (!settings.enabled) return json({ ok: false, message: "Not found." }, 404);
  if (request.method !== "POST") return json({ ok: false, message: "Method not allowed." }, 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const clientKey = Deno.env.get("PROSPECT_FINDER_CLIENT_KEY") ?? "";
  if (!supabaseUrl || !serviceKey || !clientKey) return json({ ok: false, code: "unavailable", message: "Not available." }, 503);
  if (!sameKey(request.headers.get("x-pf-client-key") ?? "", clientKey)) return json({ ok: false, code: "auth", message: "Not allowed." }, 401);

  let body: Record<string, unknown>;
  try { body = await request.json(); }
  catch { return json({ ok: false, code: "invalid", message: "Invalid request." }, 400); }

  const businessId = clean(body.businessId, 40);
  if (!UUID.test(businessId)) return json({ ok: false, code: "invalid", message: "Unknown business." }, 400);
  const note = clean(body.note, 500);
  const db = database(supabaseUrl, serviceKey);

  if (body.decision !== undefined) {
    if (body.decision !== "approved" && body.decision !== "rejected") return json({ ok: false, code: "invalid", message: "Choose approve or reject." }, 400);
    const saved = await db.insert("pf_reviews", [{ business_id: businessId, decision: body.decision, note, decided_at: new Date().toISOString() }], true);
    if (!saved) return json({ ok: false, code: "failed", message: "Could not save the review." }, 500);
  }
  if (body.stage !== undefined) {
    if (!PIPELINE_STAGES.some((s) => s.id === body.stage)) return json({ ok: false, code: "invalid", message: "Unknown stage." }, 400);
    const saved = await db.insert("pf_pipeline", [{ business_id: businessId, stage: body.stage, note, updated_at: new Date().toISOString() }], true);
    if (!saved) return json({ ok: false, code: "failed", message: "Could not save the stage." }, 500);
  }
  return json({ ok: true });
}));
