// Search: the data provider interface, the fictional sample provider and the live Firecrawl provider.
//
// Every provider only gathers pages. Scoring and filtering stay with the separate Scorer, and the
// guardrails (guardrails.ts) run on whatever a provider returns, exactly as for the sample data.
//
// The Firecrawl provider:
//   * runs only in the prospect-finder-run edge function. The edge function reads the key from the
//     Supabase secret and passes it in with the function that sends the request; the browser never
//     builds this provider, so the key cannot reach browser code. The key is never logged,
//     returned or put in an error message;
//   * is used only when settings.ts says mode "live" (see readSettings) and the pipeline allows it;
//   * claims one of the site-wide live runs for the day BEFORE any Firecrawl call: if the daily
//     limit is reached it stops with a plain message and calls nothing;
//   * keeps LinkedIn out before anything is fetched (excludeDomains in the request) and drops any
//     LinkedIn URL that still comes back (isLinkedIn), so no LinkedIn page is ever read;
//   * asks for at most settings.maxSearchResults results and never returns more.

import type { Brief, RawPage, SourceType } from "./types.ts";
import { SAMPLE_PAGES } from "./sample-data.ts";
import { isLinkedIn } from "./guardrails.ts";
import { REGIONS } from "./settings.ts";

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

export const FIRECRAWL_SEARCH_URL = "https://api.firecrawl.dev/v2/search";

// Sends the request. The edge function passes the platform's fetch; tests pass a mock.
export type SearchSend = (url: string, init: { method: "POST"; headers: Record<string, string>; body: string }) => Promise<{
  ok: boolean;
  status: number;
  json(): Promise<unknown>;
}>;

// Claims one of today's site-wide live runs. "ok" lets the search go ahead; "limit" means the
// daily limit is reached; "unavailable" means the claim could not be checked (so nothing is spent).
export type LiveRunClaim = () => Promise<"ok" | "limit" | "unavailable">;

// The daily limit is reached: the run stops before any Firecrawl call.
export class LiveLimitError extends Error {
  constructor() {
    super("Prospect Finder has reached today's limit for live searches. Please try again tomorrow.");
  }
}

// The search could not be done. Carries the HTTP status only, never the request or the reply.
export class SearchError extends Error {
  status: number;
  constructor(message: string, status = 0) {
    super(message);
    this.status = status;
  }
}

// LinkedIn is excluded in the request itself, so Firecrawl never fetches its pages for us.
const LINKEDIN_HOSTS = ["linkedin.com", "www.linkedin.com", "uk.linkedin.com", "lnkd.in"];
// Social profiles are marked as such, so the guardrails drop them as "not a business source".
const SOCIAL = /(^|\.)(facebook\.com|instagram\.com|x\.com|twitter\.com|tiktok\.com|youtube\.com|threads\.net|pinterest\.[a-z.]+)$/i;
const REGISTER = /(^|\.)(company-information\.service\.gov\.uk|companieshouse\.gov\.uk)$/i;
const LOCATIONS: Record<Brief["region"], string> = {
  "greater-manchester": "Greater Manchester,England,United Kingdom",
  uk: "United Kingdom",
};
const DESCRIPTION_CHARS = 600;
const NAME_CHARS = 120;

type WebResult = {
  url?: unknown; title?: unknown; description?: unknown; markdown?: unknown;
  metadata?: { url?: unknown; sourceURL?: unknown; title?: unknown; description?: unknown };
};

const text = (value: unknown, max: number) => typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, max) : "";

const sourceTypeFor = (host: string): SourceType => SOCIAL.test(host) ? "social-profile" : REGISTER.test(host) ? "companies-register" : "business-website";

export function briefToQuery(brief: Brief): string {
  return `${brief.sector.trim()} in ${REGIONS[brief.region].label}`.slice(0, 500);
}

export class FirecrawlSearchProvider implements SearchProvider {
  readonly id = "firecrawl";
  readonly live = true;
  // Set after a search, for the run log: how many results came back and the credits Firecrawl reported.
  lastSearch: { results: number; creditsUsed: number | null } | null = null;
  private readonly apiKey: string;
  private readonly maxResults: number;
  private readonly send: SearchSend;
  private readonly claimLiveRun: LiveRunClaim;

  constructor(options: { apiKey: string; maxResults: number; send: SearchSend; claimLiveRun: LiveRunClaim }) {
    if (!options.apiKey) throw new SearchError("Live search is not set up.");
    if (!Number.isInteger(options.maxResults) || options.maxResults < 1) throw new SearchError("Live search is not set up.");
    this.apiKey = options.apiKey;
    this.maxResults = options.maxResults;
    this.send = options.send;
    this.claimLiveRun = options.claimLiveRun;
  }

  async search(brief: Brief): Promise<RawPage[]> {
    // Spend limit first: no claim, no call.
    const claim = await this.claimLiveRun();
    if (claim === "limit") throw new LiveLimitError();
    if (claim !== "ok") throw new SearchError("Live search is not available right now.");

    const response = await this.send(FIRECRAWL_SEARCH_URL, {
      method: "POST",
      headers: { Authorization: `Bearer ${this.apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        query: briefToQuery(brief),
        limit: this.maxResults,
        sources: [{ type: "web" }],
        location: LOCATIONS[brief.region],
        country: "GB",
        excludeDomains: LINKEDIN_HOSTS,
        ignoreInvalidURLs: true,
        // Page content in the same call, so there is no second fetch per page.
        scrapeOptions: { formats: ["markdown"], onlyMainContent: true },
      }),
    });
    // Status only: the error body is never logged or passed on, in case it echoes the request.
    if (!response.ok) throw new SearchError(`Search request failed (${response.status}).`, response.status);
    const data = (await response.json()) as { success?: unknown; data?: { web?: unknown }; creditsUsed?: unknown };
    if (!data || data.success === false) throw new SearchError("Search request failed.", response.status);

    const web = Array.isArray(data.data?.web) ? (data.data.web as WebResult[]) : [];
    const pages: RawPage[] = [];
    for (const item of web) {
      if (pages.length >= this.maxResults) break;
      const url = text(item.url, 2048) || text(item.metadata?.sourceURL, 2048);
      const finalUrl = text(item.metadata?.url, 2048);
      if (!url || isLinkedIn(url) || isLinkedIn(finalUrl)) continue;
      const page = toRawPage(item, url, brief);
      if (page) pages.push(page);
    }
    this.lastSearch = { results: pages.length, creditsUsed: typeof data.creditsUsed === "number" ? data.creditsUsed : null };
    return pages;
  }
}

// One search result as a page. Only what the page itself says, each fact with its source URL.
// The live scorer confirms whether it is really a business and in the area: the pipeline only
// allows live search together with that scorer, so a page is never suggested on this guess alone.
function toRawPage(item: WebResult, url: string, brief: Brief): RawPage | null {
  let host: string;
  try { host = new URL(url).hostname.toLowerCase().replace(/^www\./, ""); } catch { return null; }
  const name = text(item.title, NAME_CHARS) || text(item.metadata?.title, NAME_CHARS) || host;
  const description = text(item.description, DESCRIPTION_CHARS) || text(item.metadata?.description, DESCRIPTION_CHARS) || text(item.markdown, DESCRIPTION_CHARS);
  const facts = [
    { kind: "name", label: "Name", value: name, sourceUrl: url },
    { kind: "website", label: "Website", value: url, sourceUrl: url },
  ];
  if (description) facts.push({ kind: "description", label: "What the page says", value: description, sourceUrl: url });
  return {
    url,
    sourceName: host,
    sourceType: sourceTypeFor(host),
    published: true, // found on the public web, published by the site itself
    businessKey: host,
    entityType: "company",
    region: brief.region === "uk" ? ["uk"] : [brief.region, "uk"],
    town: "",
    facts,
  };
}
