// Search: the data provider interface. Only the sample provider exists.
//
// A live provider (Firecrawl, plan NOT decided) would implement SearchProvider. It must:
//   * run only in an edge function, never in the browser (its key stays a Supabase secret);
//   * only gather pages; scoring and filtering are the separate Scorer's job;
//   * refuse LinkedIn URLs before fetching anything (isLinkedIn in guardrails.ts).
// No live provider is written yet: no live Firecrawl call is made anywhere in this code.

import type { Brief, RawPage } from "./types.ts";
import { SAMPLE_PAGES } from "./sample-data.ts";

export interface SearchProvider {
  readonly id: string;
  readonly live: boolean;
  search(brief: Brief): Promise<RawPage[]>;
}

// Returns fictional pages from sample-data.ts. No network, no real businesses, no client data.
export class SampleSearchProvider implements SearchProvider {
  readonly id = "sample";
  readonly live = false;
  async search(brief: Brief): Promise<RawPage[]> {
    // Like a real search, it returns pages for the region; the guardrails do the rest.
    return SAMPLE_PAGES.filter((page) => page.region.includes(brief.region) || page.entityType === "person");
  }
}
