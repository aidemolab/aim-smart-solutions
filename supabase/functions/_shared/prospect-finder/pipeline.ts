// The fixed pipeline, controlled from our side: Brief -> Search -> Read -> Score -> Suggest.
// Review and Follow up are the owner's own steps on the Review and Pipeline screens.

import type { Brief, RunResult } from "./types.ts";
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
  if (settings.mode !== "sample" || provider.live || scorer.live) throw new Error("Only sample mode is allowed until the provider, scoring model and plans are decided.");
  const problems = checkBrief(brief);
  if (problems.length) throw new BriefError(problems);

  // Search: gather pages only.
  const pages = await provider.search(brief);
  // Read: group pages into businesses and apply the guardrails.
  const { businesses, dropped } = readAndFilter(pages, brief.region, brief.includeSoleTraders);
  assertSafe(businesses);
  // Score: a separate scorer, with a reason (and a source) for every point.
  const scored = await Promise.all(businesses.map((business) => scorer.score(business, brief)));
  scored.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
  // Suggest: above the threshold, up to the number asked for.
  const limit = Math.min(brief.maxResults, settings.maxSuggestions);
  const suggestions = scored.filter((b) => b.score >= settings.minScore).slice(0, limit);
  const belowThreshold = scored.filter((b) => !suggestions.includes(b));

  return {
    brief,
    mode: "sample",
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
