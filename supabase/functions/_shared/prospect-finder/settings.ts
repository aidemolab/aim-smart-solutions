// Prospect Finder settings: the one place to change how it behaves.
//
// NOT DECIDED (Alaa, 15 Dec 2026), so these are settings, not hard-coded:
//   * demo region: Greater Manchester or UK-wide  -> PROSPECT_FINDER_REGION
//   * data provider plan (Firecrawl)              -> only the sample provider exists
//   * scoring model                               -> only the sample rules scorer exists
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

export type ProspectFinderSettings = {
  enabled: boolean;
  // null until Alaa decides: the brief then asks which region to search.
  region: RegionId | null;
  // Only "sample" exists. Live data and a live model need Alaa's decisions and his login.
  mode: "sample";
  maxSuggestions: number;
  minScore: number;
  runsPerVisitorPerDay: 1;
};

export const DEFAULTS: ProspectFinderSettings = {
  enabled: false,
  region: null,
  mode: "sample",
  maxSuggestions: 10,
  minScore: 50,
  runsPerVisitorPerDay: 1,
};

const isRegion = (value: string | undefined): value is RegionId => value === "greater-manchester" || value === "uk";

// Reads settings from plain values, so the website (NEXT_PUBLIC_ build values) and the edge
// functions (Deno.env) share one rule.
export function readSettings(env: { PROSPECT_FINDER?: string; PROSPECT_FINDER_REGION?: string }): ProspectFinderSettings {
  return {
    ...DEFAULTS,
    enabled: env.PROSPECT_FINDER === "on",
    region: isRegion(env.PROSPECT_FINDER_REGION) ? env.PROSPECT_FINDER_REGION : null,
  };
}

// What the app will never do, whatever the settings say.
export const NEVER = {
  sendsMessages: false, // no email, text, DM or letter is sent by the app
  aiCalling: false, // no AI cold-calling
  usesLinkedIn: false, // no LinkedIn data
} as const;
