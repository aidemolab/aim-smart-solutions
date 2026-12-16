// Prospect Finder settings: the one place to change how it behaves.
//
// NOT DECIDED (Alaa, 15 Dec 2026), so these are settings, not hard-coded:
//   * demo region: Greater Manchester or UK-wide  -> PROSPECT_FINDER_REGION
//   * data provider plan (Firecrawl)              -> only the sample provider exists
// DECIDED (Alaa, 16 Dec 2026): Firecrawl gathers the data; Gemini Decision 1 scores and filters
// it, through OpenRouter's Decisions endpoint. The model id lives ONLY here (SCORING_MODELS).
// The OpenRouter scorer runs only when all three hold: the feature switch is on,
// PROSPECT_FINDER_SCORER is "openrouter", and the edge function has the OPENROUTER_API_KEY secret.
// Until Alaa adds the key and says go, the sample rules scorer is used and nothing is spent.
// The feature switch is OFF unless PROSPECT_FINDER is exactly "on".

import type { PipelineStage, RegionId } from "./types.ts";

export const REGIONS: Record<RegionId, { label: string }> = {
  "greater-manchester": { label: "Greater Manchester" },
  uk: { label: "UK-wide" },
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
  // Only "sample" exists. Live data and a live model need Alaa's decisions and his login.
  mode: "sample";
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
  scorer: "sample",
  scoringModel: DEFAULT_SCORING_MODEL,
  maxSuggestions: 10,
  minScore: 50,
  runsPerVisitorPerDay: 1,
};

const isRegion = (value: string | undefined): value is RegionId => value === "greater-manchester" || value === "uk";

const isModel = (value: string | undefined): value is ScoringModel => Boolean(value && value in SCORING_MODELS);

// Reads settings from plain values, so the website (NEXT_PUBLIC_ build values) and the edge
// functions (Deno.env) share one rule.
export function readSettings(env: {
  PROSPECT_FINDER?: string; PROSPECT_FINDER_REGION?: string; PROSPECT_FINDER_SCORER?: string; PROSPECT_FINDER_MODEL?: string;
}): ProspectFinderSettings {
  return {
    ...DEFAULTS,
    enabled: env.PROSPECT_FINDER === "on",
    region: isRegion(env.PROSPECT_FINDER_REGION) ? env.PROSPECT_FINDER_REGION : null,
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
