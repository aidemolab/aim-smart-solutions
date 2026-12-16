// prospect-finder-run: runs one Prospect Finder search for a brief. Deployed 16 Dec 2026.
//
// Hidden and off by default: answers 404 unless the secret PROSPECT_FINDER is exactly "on".
// Data: the fictional sample provider by default. Live search through Firecrawl Alexandria (Maps
// business search, Companies House, then each kept business's own website; see provider.ts) is
// used ONLY when the secret PROSPECT_FINDER_SOURCE is "live" AND the secret FIRECRAWL_API_KEY is
// set (and, because only the model confirms a place is a business in the area, with the
// OpenRouter scorer). Before any Firecrawl call the run claims one of the site-wide live runs for
// the day (pf_live_run_claim, limit PROSPECT_FINDER_DAILY_RUNS); at the limit it stops with a
// plain message and calls nothing. Each live run is logged in pf_run_log (time, region, places
// found, businesses scored, credits in total and by source) with no personal data. Scoring: the sample rules
// scorer by default. Gemini Decision 1 through OpenRouter's Decisions endpoint is used ONLY when
// the secret PROSPECT_FINDER_SCORER is "openrouter" AND the secret OPENROUTER_API_KEY is set,
// i.e. after Alaa adds the key and says go. The key is read here, server-side, and never logged
// or returned. It never sends a message or places a call.
//
// Steps: switch -> honeypot -> Turnstile -> brief checks -> one run per visitor per day
// (pf_run_claim, hashed IP) -> Search -> Read + guardrails -> Score -> Suggest -> store the run
// (pf_runs, pf_businesses, pf_facts) -> return the suggestions with a source link on every fact.
//
// Secrets (Supabase > Edge Functions > Secrets; Alaa's login): SUPABASE_URL,
// SUPABASE_SERVICE_ROLE_KEY, TURNSTILE_SECRET_KEY (already set for the forms), PROSPECT_FINDER
// ("on" to switch on), optional PROSPECT_FINDER_REGION, RATE_LIMIT_SALT, ALLOWED_ORIGINS.
// Scoring with OpenRouter (Alaa's go): OPENROUTER_API_KEY, PROSPECT_FINDER_SCORER="openrouter",
// optional PROSPECT_FINDER_MODEL (defaults to the model in settings.ts).
// Live search (Alaa's go): FIRECRAWL_API_KEY, PROSPECT_FINDER_SOURCE="live", optional
// PROSPECT_FINDER_MAPS_PAGES (default 3), PROSPECT_FINDER_CH_CHECKS (default 10),
// PROSPECT_FINDER_SITE_READS (default 10) and PROSPECT_FINDER_DAILY_RUNS (default 3).
// Needs migrations 20261215120000_prospect_finder.sql, 20261216120000_prospect_finder_live_search.sql
// and 20261216170000_prospect_finder_alexandria.sql.

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { withCors } from "../_shared/cors.ts";
import { clean, clientIp, database, json, sha256Hex, verifyTurnstile } from "../_shared/pf-http.ts";
import { readSettings } from "../_shared/prospect-finder/settings.ts";
import { BriefError, runPipeline } from "../_shared/prospect-finder/pipeline.ts";
import { AlexandriaProvider, LiveLimitError, SampleSearchProvider, SearchError, type SearchProvider } from "../_shared/prospect-finder/provider.ts";
import { SampleRulesScorer, type Scorer } from "../_shared/prospect-finder/scoring.ts";
import { OpenRouterDecisionsScorer, ScoringError } from "../_shared/prospect-finder/openrouter-scorer.ts";
import type { Brief, BusinessType, RegionId } from "../_shared/prospect-finder/types.ts";

Deno.serve(withCors(async (request: Request) => {
  const settings = readSettings({
    PROSPECT_FINDER: Deno.env.get("PROSPECT_FINDER"),
    PROSPECT_FINDER_REGION: Deno.env.get("PROSPECT_FINDER_REGION"),
    PROSPECT_FINDER_SCORER: Deno.env.get("PROSPECT_FINDER_SCORER"),
    PROSPECT_FINDER_MODEL: Deno.env.get("PROSPECT_FINDER_MODEL"),
    PROSPECT_FINDER_SOURCE: Deno.env.get("PROSPECT_FINDER_SOURCE"),
    FIRECRAWL_API_KEY: Deno.env.get("FIRECRAWL_API_KEY"),
    PROSPECT_FINDER_MAPS_PAGES: Deno.env.get("PROSPECT_FINDER_MAPS_PAGES"),
    PROSPECT_FINDER_CH_CHECKS: Deno.env.get("PROSPECT_FINDER_CH_CHECKS"),
    PROSPECT_FINDER_SITE_READS: Deno.env.get("PROSPECT_FINDER_SITE_READS"),
    PROSPECT_FINDER_DAILY_RUNS: Deno.env.get("PROSPECT_FINDER_DAILY_RUNS"),
  });
  if (!settings.enabled) return json({ ok: false, message: "Not found." }, 404);
  if (request.method !== "POST") return json({ ok: false, message: "Method not allowed." }, 405);
  if (Number(request.headers.get("content-length") || 0) > 5000) return json({ ok: false, message: "Request too large." }, 413);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const turnstileSecret = Deno.env.get("TURNSTILE_SECRET_KEY");
  if (!supabaseUrl || !serviceKey || !turnstileSecret) return json({ ok: false, code: "unavailable", message: "Prospect Finder is not available right now." }, 503);

  // Choose the scorer before anything else counts against the visitor's daily run.
  let scorer: Scorer = new SampleRulesScorer();
  if (settings.scorer === "openrouter") {
    const openRouterKey = Deno.env.get("OPENROUTER_API_KEY") ?? "";
    if (!openRouterKey) return json({ ok: false, code: "unavailable", message: "Prospect Finder is not available right now." }, 503);
    scorer = new OpenRouterDecisionsScorer({ apiKey: openRouterKey, model: settings.scoringModel, send: fetch });
  }
  // Live search needs the live scorer too; otherwise say so before the visitor's run is counted.
  if (settings.mode === "live" && settings.scorer !== "openrouter") return json({ ok: false, code: "unavailable", message: "Prospect Finder is not available right now." }, 503);

  let body: Record<string, unknown>;
  try { body = await request.json(); }
  catch { return json({ ok: false, code: "invalid", message: "Invalid request." }, 400); }

  if (clean(body.website, 500)) return json({ ok: true, suggestions: [] }); // honeypot

  const ip = clientIp(request);
  if (!(await verifyTurnstile(turnstileSecret, clean(body.turnstileToken, 4096), ip))) {
    return json({ ok: false, code: "captcha", message: "Please complete the security check and try again." }, 403);
  }

  // The region is a setting until Alaa decides; if it is set, the brief cannot change it.
  const asked = clean(body.region, 40);
  const region = (settings.region ?? asked) as RegionId;
  const brief: Brief = {
    sector: clean(body.sector, 80),
    idealCustomer: clean(body.idealCustomer, 300),
    region,
    maxResults: Number(body.maxResults) || 5,
    // "any" unless the brief chooses a type: the sole-trader label never switches on by default.
    businessType: (clean(body.businessType, 10) || "any") as BusinessType,
    town: clean(body.town, 60),
  };

  const db = database(supabaseUrl, serviceKey);
  const visitor = await sha256Hex((Deno.env.get("RATE_LIMIT_SALT") ?? "") + "pf:" + ip);
  const claim = await db.rpc("pf_run_claim", { p_visitor_hash: visitor });
  if (claim === "visitor") return json({ ok: false, code: "limit", message: "You can run Prospect Finder once a day. Please try again tomorrow." }, 429);
  if (claim !== "ok") return json({ ok: false, code: "unavailable", message: "Prospect Finder is not available right now." }, 503);

  // The provider comes from the settings. The Firecrawl key is read here, server-side only.
  // It is passed to the provider and never logged or returned.
  const liveLog = { id: 0 }; // the pf_run_log row of this live run, once claimed
  let provider: SearchProvider = new SampleSearchProvider();
  if (settings.mode === "live") {
    provider = new AlexandriaProvider({
      apiKey: Deno.env.get("FIRECRAWL_API_KEY") ?? "",
      limits: { mapsPages: settings.mapsPages, companiesHouseChecks: settings.companiesHouseChecks, siteReads: settings.siteReads },
      send: fetch,
      // Called by the provider before any Firecrawl call, after the brief has passed its checks.
      claimLiveRun: async () => {
        if (settings.dailyLiveRuns < 1) return "limit";
        const id = await db.rpc("pf_live_run_claim", { p_max_runs: settings.dailyLiveRuns, p_region: brief.region });
        if (id === 0) return "limit";
        if (typeof id !== "number" || id < 1) return "unavailable";
        liveLog.id = id;
        return "ok";
      },
    });
  }

  try {
    const result = await runPipeline(brief, { provider, scorer, settings });
    if (liveLog.id > 0 && provider instanceof AlexandriaProvider) {
      const last = provider.lastRun;
      const credits = last ? last.credits.maps + last.credits.companiesHouse + last.credits.websites : null;
      // Counts and credits only: no business names, no personal data.
      await db.rpc("pf_live_run_finish", {
        p_id: liveLog.id,
        p_result_count: last?.places ?? 0,
        p_businesses_scored: result.stages.find((s) => s.stage === "Read")?.count ?? 0,
        p_credits_used: credits,
        p_credits_by_source: last ? {
          maps: last.credits.maps, companies_house: last.credits.companiesHouse, websites: last.credits.websites,
          all_reported: last.creditsReported,
          calls: { maps: last.calls.maps, companies_house: last.calls.companiesHouse, websites: last.calls.websites },
        } : null,
      });
    }
    const [run] = await db.insert("pf_runs", [{
      mode: result.mode, region: brief.region, sector: brief.sector, ideal_customer: brief.idealCustomer,
      max_results: brief.maxResults, include_sole_traders: brief.businessType === "solo" || brief.businessType === "any",
      business_type: brief.businessType, town: brief.town ?? "",
      stage_counts: Object.fromEntries(result.stages.map((s) => [s.stage, s.count])),
      dropped: result.dropped,
    }]) ?? [];
    if (run?.id) {
      for (const business of result.suggestions) {
        const [row] = await db.insert("pf_businesses", [{
          run_id: run.id, business_key: business.key, name: business.name, town: business.town,
          entity_type: business.entityType, sole_trader: business.soleTrader, register: business.register, size: business.size,
          score: business.score, reasons: business.reasons,
        }]) ?? [];
        if (row?.id) {
          await db.insert("pf_facts", business.facts.map((f) => ({ business_id: row.id, kind: f.kind, label: f.label, value: f.value, source_url: f.sourceUrl, source_name: f.sourceName })));
        }
      }
    }
    return json({ ok: true, runId: run?.id ?? null, result });
  } catch (error) {
    if (error instanceof BriefError) return json({ ok: false, code: "brief", message: error.problems.join(" ") }, 400);
    if (error instanceof LiveLimitError) return json({ ok: false, code: "daily-limit", message: error.message }, 429);
    if (error instanceof SearchError) {
      console.error("Prospect Finder search failed with status", error.status);
      return json({ ok: false, code: "search", message: "The search could not be done. Please try again tomorrow." }, 502);
    }
    // Logs the HTTP status only: never the key, the request or the provider's reply.
    if (error instanceof ScoringError) {
      console.error("Prospect Finder scoring failed with status", error.status);
      return json({ ok: false, code: "scoring", message: "The run could not be scored. Please try again tomorrow." }, 502);
    }
    console.error("Prospect Finder run failed:", error instanceof Error ? error.message : "Unknown error");
    return json({ ok: false, code: "failed", message: "The run did not finish. Please try again tomorrow." }, 500);
  }
}));
