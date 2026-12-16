// Prospect Finder settings: the one place to change how it behaves.
//
// NOT DECIDED (Alaa, 15 Dec 2026), so these are settings, not hard-coded:
//   * demo region: Greater Manchester or UK-wide  -> PROSPECT_FINDER_REGION
//   * data provider plan (Firecrawl)              -> sample data unless PROSPECT_FINDER_SOURCE is "live"
// DECIDED (Alaa, 16 Dec 2026): Firecrawl gathers the data; Gemini Decision 1 scores and filters
// it, through OpenRouter's Decisions endpoint. The model id lives ONLY here (SCORING_MODELS).
// The OpenRouter scorer runs only when all three hold: the feature switch is on,
// PROSPECT_FINDER_SCORER is "openrouter", and the edge function has the OPENROUTER_API_KEY secret.
// Until Alaa adds the key and says go, the sample rules scorer is used and nothing is spent.
// The feature switch is OFF unless PROSPECT_FINDER is exactly "on".
//
// Live search runs only when BOTH hold: PROSPECT_FINDER_SOURCE is exactly "live" AND the edge
// function has the FIRECRAWL_API_KEY secret. Otherwise the fictional sample data is used.
// DECIDED (Alaa, 16 Dec 2026): Firecrawl Alexandria is the main data source, open-web search second.
// Live search uses Alexandria's Maps business search, then Companies House, then reads each kept
// business's own website. The plain web search is no longer used.
// Spend limits are secrets too, with these defaults when unset or not a whole number:
//   PROSPECT_FINDER_MAPS_PAGES: Maps pages per run (default 3: up to 60 places, about 30 credits).
//   PROSPECT_FINDER_CH_CHECKS:  Companies House searches per run (default 10, 5 credits each).
//   PROSPECT_FINDER_SITE_READS: websites read per run (default 10).
//   PROSPECT_FINDER_DAILY_RUNS: most live runs across the whole site in 24 hours (default 3; 0 stops them).
// The one-run-per-visitor-per-day rule is separate and unchanged.

import type { BusinessType, PipelineStage, RegionId } from "./types.ts";

export const REGIONS: Record<RegionId, { label: string }> = {
  "greater-manchester": { label: "Greater Manchester" },
  uk: { label: "UK-wide" },
};

// The business-type choice on the brief (Alaa, 16 Dec 2026). "any" is the default.
export const BUSINESS_TYPES: Record<BusinessType, { label: string; hint: string }> = {
  any: { label: "Any", hint: "Every type, each labelled" },
  solo: { label: "Solo traders", hint: "Businesses not on Companies House" },
  micro: { label: "Micro businesses", hint: "Registered companies, micro where the size is known" },
  small: { label: "Small businesses", hint: "Registered companies, small where the size is known" },
};

export const PIPELINE_STAGES: { id: PipelineStage; label: string }[] = [
  { id: "to-contact", label: "To contact" },
  { id: "contacted", label: "Contacted by you" },
  { id: "in-conversation", label: "In conversation" },
  { id: "won", label: "Won" },
  { id: "not-now", label: "Not now" },
];

// The scoring models that can be chosen. Gemini Decision 1 is Alaa's choice; Decision 2 exists
// and is switchable with PROSPECT_FINDER_MODEL, but has not been chosen.
export const SCORING_MODELS = {
  "google/gemini-decision-1": "Gemini Decision 1",
  "google/gemini-decision-2": "Gemini Decision 2",
} as const;
export type ScoringModel = keyof typeof SCORING_MODELS;
export const DEFAULT_SCORING_MODEL: ScoringModel = "google/gemini-decision-1";

export type ProspectFinderSettings = {
  enabled: boolean;
  // null until Alaa decides: the brief then asks which region to search.
  region: RegionId | null;
  // "sample" (default): fictional pages, no network. "live": Firecrawl Alexandria (needs the key).
  mode: "sample" | "live";
  // Spend limits for live search.
  mapsPages: number;
  companiesHouseChecks: number;
  siteReads: number;
  dailyLiveRuns: number;
  // Which scorer runs. "sample" (default) makes no network call. "openrouter" needs the key.
  scorer: "sample" | "openrouter";
  scoringModel: ScoringModel;
  maxSuggestions: number;
  minScore: number;
  runsPerVisitorPerDay: 1;
};

export const DEFAULTS: ProspectFinderSettings = {
  enabled: false,
  region: null,
  mode: "sample",
  mapsPages: 3,
  companiesHouseChecks: 10,
  siteReads: 10,
  dailyLiveRuns: 3,
  scorer: "sample",
  scoringModel: DEFAULT_SCORING_MODEL,
  maxSuggestions: 10,
  minScore: 50,
  runsPerVisitorPerDay: 1,
};

const isRegion = (value: string | undefined): value is RegionId => value === "greater-manchester" || value === "uk";

// A whole number in range, or the default. Anything else (blank, "ten", 2.5) keeps the default.
const wholeNumber = (value: string | undefined, min: number, max: number, fallback: number): number => {
  if (!value || !/^\d+$/.test(value.trim())) return fallback;
  const n = Number(value.trim());
  return n >= min && n <= max ? n : fallback;
};

const isModel = (value: string | undefined): value is ScoringModel => Boolean(value && value in SCORING_MODELS);

// Reads settings from plain values, so the website (NEXT_PUBLIC_ build values) and the edge
// functions (Deno.env) share one rule.
export function readSettings(env: {
  PROSPECT_FINDER?: string; PROSPECT_FINDER_REGION?: string; PROSPECT_FINDER_SCORER?: string; PROSPECT_FINDER_MODEL?: string;
  // Only whether the key is set matters here; the key itself is never stored in the settings.
  PROSPECT_FINDER_SOURCE?: string; FIRECRAWL_API_KEY?: string;
  PROSPECT_FINDER_MAPS_PAGES?: string; PROSPECT_FINDER_CH_CHECKS?: string; PROSPECT_FINDER_SITE_READS?: string;
  PROSPECT_FINDER_DAILY_RUNS?: string;
}): ProspectFinderSettings {
  return {
    ...DEFAULTS,
    enabled: env.PROSPECT_FINDER === "on",
    region: isRegion(env.PROSPECT_FINDER_REGION) ? env.PROSPECT_FINDER_REGION : null,
    mode: env.PROSPECT_FINDER_SOURCE === "live" && Boolean(env.FIRECRAWL_API_KEY?.trim()) ? "live" : "sample",
    mapsPages: wholeNumber(env.PROSPECT_FINDER_MAPS_PAGES, 1, 10, DEFAULTS.mapsPages),
    companiesHouseChecks: wholeNumber(env.PROSPECT_FINDER_CH_CHECKS, 0, 60, DEFAULTS.companiesHouseChecks),
    siteReads: wholeNumber(env.PROSPECT_FINDER_SITE_READS, 0, 60, DEFAULTS.siteReads),
    dailyLiveRuns: wholeNumber(env.PROSPECT_FINDER_DAILY_RUNS, 0, 1000, DEFAULTS.dailyLiveRuns),
    scorer: env.PROSPECT_FINDER_SCORER === "openrouter" ? "openrouter" : "sample",
    // An unknown model id falls back to the default rather than calling something unchosen.
    scoringModel: isModel(env.PROSPECT_FINDER_MODEL) ? env.PROSPECT_FINDER_MODEL : DEFAULT_SCORING_MODEL,
  };
}

// What the app will never do, whatever the settings say.
export const NEVER = {
  sendsMessages: false, // no email, text, DM or letter is sent by the app
  aiCalling: false, // no AI cold-calling
  usesLinkedIn: false, // no LinkedIn data
} as const;
