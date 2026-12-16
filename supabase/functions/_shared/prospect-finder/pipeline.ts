// The fixed pipeline, controlled from our side: Brief -> Search -> Read -> Score -> Suggest.
// Review and Follow up are the owner's own steps on the Review and Pipeline screens.

import type { Brief, RunResult, ScoredBusiness } from "./types.ts";
import type { SearchProvider } from "./provider.ts";
import type { Scorer } from "./scoring.ts";
import type { ProspectFinderSettings } from "./settings.ts";
import { assertSafe, checkBrief, readAndFilter } from "./guardrails.ts";

export class BriefError extends Error {
  problems: string[];
  constructor(problems: string[]) {
    super(problems.join(" "));
    this.problems = problems;
  }
}

export async function runPipeline(
  brief: Brief,
  deps: { provider: SearchProvider; scorer: Scorer; settings: ProspectFinderSettings; now?: Date },
): Promise<RunResult> {
  const { provider, scorer, settings } = deps;
  // Data: the sample provider, or Firecrawl only when the settings choose live search (secret
  // PROSPECT_FINDER_SOURCE="live" plus the key). Live search also needs the live OpenRouter scorer,
  // because only the model confirms that a page found on the web is a business in the area.
  if (provider.live) {
    const liveAllowed = settings.mode === "live" && provider.id === "firecrawl" && settings.scorer === "openrouter" && scorer.live && scorer.id === "openrouter";
    if (!liveAllowed) throw new Error("Only sample mode is allowed unless the settings choose live search with the OpenRouter scorer.");
  }
  // Scoring: a live scorer only when the settings choose OpenRouter (Alaa's go: key + setting).
  if (scorer.live && !(settings.scorer === "openrouter" && scorer.id === "openrouter")) throw new Error("Only sample mode is allowed until the provider, scoring model and plans are decided.");
  const problems = checkBrief(brief);
  if (problems.length) throw new BriefError(problems);

  // Search: gather pages only.
  const pages = await provider.search(brief);
  // Read: group pages into businesses and apply the guardrails.
  const { businesses, dropped } = readAndFilter(pages, brief.region, brief.includeSoleTraders);
  assertSafe(businesses);
  // Score: a separate scorer, with a reason (and a source) for every point.
  // One at a time, so a failing or slow scorer is not hit with a burst of requests.
  const all: ScoredBusiness[] = [];
  for (const business of businesses) all.push(await scorer.score(business, brief));
  // Anything the scorer finds breaks a rule (not a business, outside the area, not answered) is dropped.
  for (const b of all) if (b.excluded) dropped.push({ what: b.name, reason: b.excluded });
  const scored = all.filter((b) => !b.excluded);
  assertSafe(scored);
  scored.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
  // Suggest: above the threshold, up to the number asked for.
  const limit = Math.min(brief.maxResults, settings.maxSuggestions);
  const suggestions = scored.filter((b) => b.score >= settings.minScore).slice(0, limit);
  const belowThreshold = scored.filter((b) => !suggestions.includes(b));

  return {
    brief,
    mode: provider.live ? "live" : "sample",
    startedAt: (deps.now ?? new Date()).toISOString(),
    suggestions,
    belowThreshold,
    dropped,
    stages: [
      { stage: "Search", count: pages.length },
      { stage: "Read", count: businesses.length },
      { stage: "Score", count: scored.length },
      { stage: "Suggest", count: suggestions.length },
    ],
  };
}
