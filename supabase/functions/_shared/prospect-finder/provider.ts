// Search: the data provider interface, the fictional sample provider and the live Firecrawl
// Alexandria provider.
//
// Every provider only gathers pages. Scoring and filtering stay with the separate Scorer, and the
// guardrails (guardrails.ts) run on whatever a provider returns, exactly as for the sample data.
//
// The Alexandria provider (Alaa, 16 Dec 2026: Firecrawl Alexandria is the main data source):
//   1. Maps (Alexandria "firecrawl-maps", "businesses/search", 10 credits a page of up to 20
//      places): finds businesses for "<trade> in <area>" in the UK, pages with next_cursor up to
//      the Maps page limit, de-duplicates by feature_id and keeps only places that are operational.
//   2. Companies House (Alexandria "find-and-update-company-information-service-gov-uk",
//      "companies/advanced_search", 5 credits a search): one search per place, up to the limit, by
//      name and registered office town, active companies only. A match means a registered company;
//      no match is labelled "Not on Companies House" (probably a sole trader or partnership, not a
//      fact). The size comes from the accounts category when the record shows it, else "not known".
//   3. The business's own website (Firecrawl scrape), up to the site-read limit: what it does and a
//      published business email. Never LinkedIn or a social profile.
// It:
//   * runs only in the prospect-finder-run edge function. The edge function reads the key from the
//     Supabase secret and passes it in with the function that sends the request; the browser never
//     builds this provider, so the key cannot reach browser code. The key is never logged,
//     returned or put in an error message;
//   * is used only when settings.ts says mode "live" (see readSettings) and the pipeline allows it;
//   * claims one of the site-wide live runs for the day BEFORE any call: if the daily limit is
//     reached it stops with a plain message and calls nothing;
//   * never reads a LinkedIn page (isLinkedIn) or a social profile;
//   * keeps every fact's source link: the Maps listing for Maps facts, the Companies House record for
//     the company status, and the website for what the website says.

import type { Brief, CompanySize, CreditsBySource, RawFact, RawPage, RegisterStatus } from "./types.ts";
import { SAMPLE_PAGES } from "./sample-data.ts";
import { isLinkedIn, keepsType } from "./guardrails.ts";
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

// One endpoint for everything: an `alexandria` body runs a provider capability; a `url` body
// reads one web page. (Firecrawl docs, "Alexandria": POST /v2/scrape with
// {"alexandria": {"provider", "capability", "options"}}; results in data.alexandria[], each with
// its creditsCost.)
export const FIRECRAWL_SCRAPE_URL = "https://api.firecrawl.dev/v2/scrape";
export const MAPS = { provider: "firecrawl-maps", capability: "businesses/search" } as const;
export const COMPANIES_HOUSE = { provider: "find-and-update-company-information-service-gov-uk", capability: "companies/advanced_search" } as const;
// Most businesses passed on to scoring in one run, whatever the limits, so a run stays quick.
export const MAX_CANDIDATES = 20;

// Sends the request. The edge function passes the platform's fetch; tests pass a mock.
export type SearchSend = (url: string, init: { method: "POST"; headers: Record<string, string>; body: string }) => Promise<{
  ok: boolean;
  status: number;
  json(): Promise<unknown>;
}>;

// Claims one of today's site-wide live runs. "ok" lets the search go ahead; "limit" means the
// daily limit is reached; "unavailable" means the claim could not be checked (so nothing is spent).
export type LiveRunClaim = () => Promise<"ok" | "limit" | "unavailable">;

// The daily limit is reached: the run stops before any call.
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

export type LiveLimits = { mapsPages: number; companiesHouseChecks: number; siteReads: number };

// Social profiles are not the business's own website, so they are never read.
const SOCIAL = /(^|\.)(facebook\.com|instagram\.com|x\.com|twitter\.com|tiktok\.com|youtube\.com|threads\.net|pinterest\.[a-z.]+|linktr\.ee)$/i;
// Greater Manchester, as a circle around the city centre: places outside it are dropped by Maps.
const GM_CENTRE = { latitude: 53.4808, longitude: -2.2426, radius_km: 25 };
const UK_POSTCODE = /\b[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}\b/i;
// Role mailboxes only: an address at the business's own domain that names a person is left out.
const ROLE_MAILBOX = /^(info|enquiries|enquiry|hello|office|contact|sales|admin|bookings|booking|mail|accounts|reception|team|support|help|service|lettings|jobs)$/i;
const DESCRIPTION_CHARS = 600;

type Place = {
  feature_id?: unknown; name?: unknown; categories?: unknown; address?: unknown; address_lines?: unknown;
  phone?: unknown; website?: unknown; rating?: unknown; review_count?: unknown; maps_url?: unknown; business_status?: unknown;
};
type CompanyRecord = { name?: unknown; status?: unknown; company_number?: unknown; company_type?: unknown; url?: unknown; address?: unknown; accounts?: unknown; accounts_category?: unknown };
type Check = { register: RegisterStatus; size: CompanySize | null; record?: CompanyRecord };
type AlexandriaItem = { data?: unknown; records?: unknown; error?: unknown; creditsCost?: unknown };

const text = (value: unknown, max: number) => typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, max) : "";
const httpsUrl = (value: unknown): string => {
  const url = text(value, 2048);
  try { return new URL(url).protocol === "https:" ? url : ""; } catch { return ""; }
};
const hostOf = (url: string) => { try { return new URL(url).hostname.toLowerCase().replace(/^www\./, ""); } catch { return ""; } };

// The area in words: the town if the brief gives one, else the region.
export function areaOf(brief: Brief): string {
  const town = (brief.town ?? "").trim();
  return town || (brief.region === "uk" ? "the United Kingdom" : REGIONS[brief.region].label);
}

export function briefToQuery(brief: Brief): string {
  return `${brief.sector.trim()} in ${areaOf(brief)}`.slice(0, 200);
}

// The Maps options for one page. Same query and centre on every page, as next_cursor needs.
export function mapsOptions(brief: Brief, cursor?: string): Record<string, unknown> {
  const town = (brief.town ?? "").trim();
  const options: Record<string, unknown> = { query: briefToQuery(brief), country: "gb", include_opening_hours: false };
  if (town) options.locality = town;
  if (brief.region === "greater-manchester") Object.assign(options, GM_CENTRE);
  if (cursor) options.cursor = cursor;
  return options;
}

// The town from a UK Maps address: the last line before the country, without its postcode.
export function townFrom(place: Place): string {
  const lines = Array.isArray(place.address_lines) ? place.address_lines.filter((l): l is string => typeof l === "string") : text(place.address, 300).split(",");
  const parts = lines.map((l) => l.replace(UK_POSTCODE, "").trim()).filter((l) => l && !/^(uk|united kingdom|england)$/i.test(l));
  return text(parts[parts.length - 1], 60);
}

// Company names compared without case, punctuation or the legal ending.
export const normaliseName = (name: string) => name.toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9 ]+/g, " ")
  .replace(/\b(ltd|limited|llp|plc|cic|the|uk)\b/g, " ").replace(/\s+/g, " ").trim();

function sizeFrom(record: CompanyRecord): CompanySize {
  const category = JSON.stringify(record.accounts ?? record.accounts_category ?? "").toLowerCase();
  if (category.includes("micro")) return "micro";
  if (category.includes("small")) return "small";
  return "not-known";
}

export class AlexandriaProvider implements SearchProvider {
  readonly id = "alexandria";
  readonly live = true;
  // Set after a search, for the run log: what was found and the credits Firecrawl reported.
  lastRun: { places: number; candidates: number; credits: CreditsBySource; creditsReported: boolean; calls: CreditsBySource } | null = null;
  private readonly apiKey: string;
  private readonly limits: LiveLimits;
  private readonly send: SearchSend;
  private readonly claimLiveRun: LiveRunClaim;
  private credits: CreditsBySource = { maps: 0, companiesHouse: 0, websites: 0 };
  private calls: CreditsBySource = { maps: 0, companiesHouse: 0, websites: 0 };
  private creditsReported = true;

  constructor(options: { apiKey: string; limits: LiveLimits; send: SearchSend; claimLiveRun: LiveRunClaim }) {
    const { mapsPages, companiesHouseChecks, siteReads } = options.limits ?? {};
    if (!options.apiKey) throw new SearchError("Live search is not set up.");
    if (!Number.isInteger(mapsPages) || mapsPages < 1 || !Number.isInteger(companiesHouseChecks) || companiesHouseChecks < 0 || !Number.isInteger(siteReads) || siteReads < 0) {
      throw new SearchError("Live search is not set up.");
    }
    this.apiKey = options.apiKey;
    this.limits = options.limits;
    this.send = options.send;
    this.claimLiveRun = options.claimLiveRun;
  }

  async search(brief: Brief): Promise<RawPage[]> {
    // Spend limit first: no claim, no call.
    const claim = await this.claimLiveRun();
    if (claim === "limit") throw new LiveLimitError();
    if (claim !== "ok") throw new SearchError("Live search is not available right now.");

    const places = await this.findPlaces(brief);
    // Companies House, in Maps order, up to the limit. The rest are "not-checked".
    const checks = new Map<string, Check>();
    for (const place of places.slice(0, this.limits.companiesHouseChecks)) checks.set(String(place.feature_id), await this.checkRegister(place));
    const candidates = places
      .map((place) => ({ place, check: checks.get(String(place.feature_id)) ?? { register: "not-checked" as const, size: null } }))
      .filter(({ check }) => keepsType(brief.businessType, check.register, check.size))
      .slice(0, MAX_CANDIDATES);

    const pages: RawPage[] = [];
    let reads = 0;
    for (const { place, check } of candidates) {
      pages.push(...this.placePages(place, check, brief));
      const site = ownWebsite(place);
      if (site && reads < this.limits.siteReads) {
        reads++;
        const page = await this.readWebsite(site, place, check, brief);
        if (page) pages.push(page);
      }
    }
    this.lastRun = { places: places.length, candidates: candidates.length, credits: { ...this.credits }, creditsReported: this.creditsReported, calls: { ...this.calls } };
    return pages;
  }

  // One Alexandria call. Returns the item, or null when the provider answered with an error.
  private async alexandria(call: { provider: string; capability: string; options: Record<string, unknown> }, source: keyof CreditsBySource): Promise<AlexandriaItem | null> {
    this.calls[source]++;
    const response = await this.post({ alexandria: call });
    const body = (await response.json()) as { success?: unknown; data?: { alexandria?: unknown } } | null;
    const item = Array.isArray(body?.data?.alexandria) ? (body.data.alexandria[0] as AlexandriaItem | undefined) : undefined;
    if (!item) throw new SearchError("Search request failed.", response.status);
    this.addCredits(source, item.creditsCost);
    return item.error ? null : item;
  }

  private async post(payload: unknown) {
    const response = await this.send(FIRECRAWL_SCRAPE_URL, {
      method: "POST",
      headers: { Authorization: `Bearer ${this.apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    // Status only: the error body is never logged or passed on, in case it echoes the request.
    if (!response.ok) throw new SearchError(`Search request failed (${response.status}).`, response.status);
    return response;
  }

  private addCredits(source: keyof CreditsBySource, cost: unknown) {
    if (typeof cost === "number" && Number.isFinite(cost) && cost >= 0) this.credits[source] += cost;
    else this.creditsReported = false;
  }

  // Maps pages, up to the limit, de-duplicated by feature_id, operational places only.
  private async findPlaces(brief: Brief): Promise<Place[]> {
    const seen = new Set<string>();
    const places: Place[] = [];
    let cursor: string | undefined;
    for (let page = 0; page < this.limits.mapsPages; page++) {
      const item = await this.alexandria({ ...MAPS, options: mapsOptions(brief, cursor) }, "maps");
      // An error here (for example no place in the area) ends the search with what was found.
      if (!item) break;
      const data = (item.data ?? {}) as { results?: unknown; has_more?: unknown; next_cursor?: unknown };
      const results = Array.isArray(item.records) ? item.records : Array.isArray(data.results) ? data.results : [];
      for (const place of results as Place[]) {
        const id = text(place?.feature_id, 200);
        if (!id || seen.has(id)) continue;
        seen.add(id);
        if (place.business_status !== "operational") continue;
        if (!text(place.name, 200) || !httpsUrl(place.maps_url)) continue;
        places.push(place);
      }
      cursor = typeof data.next_cursor === "string" && data.next_cursor ? data.next_cursor : undefined;
      if (data.has_more !== true || !cursor) break;
    }
    return places;
  }

  // One Companies House search for one place: by name, in the town of its address, active only.
  private async checkRegister(place: Place): Promise<Check> {
    const name = normaliseName(text(place.name, 200));
    if (name.length < 3) return { register: "not-checked", size: null };
    const options: Record<string, unknown> = { name_includes: name.split(" ").slice(0, 6).join(" "), statuses: ["active"] };
    const town = townFrom(place);
    if (town) options.registered_office_contains = town;
    const item = await this.alexandria({ ...COMPANIES_HOUSE, options }, "companiesHouse");
    if (!item) return { register: "not-checked", size: null };
    const data = (item.data ?? {}) as { records?: unknown };
    const records = (Array.isArray(item.records) ? item.records : Array.isArray(data.records) ? data.records : []) as CompanyRecord[];
    const match = records.find((r) => normaliseName(text(r?.name, 200)) === name && /active/i.test(text(r?.status, 40)) && httpsUrl(r?.url));
    return match ? { register: "registered", size: sizeFrom(match), record: match } : { register: "not-found", size: null };
  }

  // The Maps listing as a page, and the Companies House record when there is one.
  private placePages(place: Place, check: Check, brief: Brief): RawPage[] {
    const mapsUrl = httpsUrl(place.maps_url);
    const key = `maps:${text(place.feature_id, 200)}`;
    const town = townFrom(place) || (brief.town ?? "").trim();
    const region: RawPage["region"] = brief.region === "uk" ? ["uk"] : [brief.region, "uk"];
    const entityType = check.register === "registered" ? "company" : "unregistered";
    const fact = (kind: string, label: string, value: string): RawFact => ({ kind, label, value, sourceUrl: mapsUrl });
    const facts: RawFact[] = [fact("name", "Name", text(place.name, 120))];
    const categories = Array.isArray(place.categories) ? place.categories.filter((c): c is string => typeof c === "string").slice(0, 4).join(", ") : "";
    if (categories) facts.push(fact("sector", "What it does (Maps)", text(categories, 200)));
    if (town) facts.push(fact("town", "Town", town));
    // A street address only for a registered company: an unregistered trader's address may be a home.
    if (check.register === "registered" && text(place.address, 300)) facts.push(fact("business-address", "Address (Maps)", text(place.address, 300)));
    if (text(place.phone, 40)) facts.push(fact("business-phone", "Business phone (Maps)", text(place.phone, 40)));
    const site = text(place.website, 2048);
    if (site && !isLinkedIn(site) && !SOCIAL.test(hostOf(site))) facts.push(fact("website", "Website", site));
    if (typeof place.rating === "number") {
      const reviews = typeof place.review_count === "number" ? ` from ${place.review_count} reviews` : "";
      facts.push(fact("rating", "Maps rating", `${place.rating}${reviews}`));
    }
    const pages: RawPage[] = [{
      url: mapsUrl, sourceName: "Maps listing", sourceType: "business-directory", published: true,
      businessKey: key, entityType, region, town, facts, register: check.register, size: check.size ?? undefined,
    }];
    const record = check.record;
    if (record) {
      const url = httpsUrl(record.url);
      const number = text(record.company_number, 20);
      const cfacts: RawFact[] = [{ kind: "company-status", label: "Companies House", value: `Active ${text(record.company_type, 80).toLowerCase() || "company"}${number ? `, number ${number}` : ""}`, sourceUrl: url }];
      if (text(record.address, 300)) cfacts.push({ kind: "registered-office", label: "Registered office", value: text(record.address, 300), sourceUrl: url });
      pages.push({ url, sourceName: "Companies House", sourceType: "companies-register", published: true, businessKey: key, entityType, region, town, facts: cfacts, register: check.register, size: check.size ?? undefined });
    }
    return pages;
  }

  // Reads the business's own website. A failed read is skipped; the run goes on without it.
  private async readWebsite(site: string, place: Place, check: Check, brief: Brief): Promise<RawPage | null> {
    this.calls.websites++;
    let body: { data?: { markdown?: unknown; metadata?: { url?: unknown; creditsUsed?: unknown } } } | null;
    try {
      const response = await this.post({ url: site, formats: ["markdown"], onlyMainContent: true });
      body = (await response.json()) as typeof body;
    } catch (error) {
      if (error instanceof SearchError && (error.status === 401 || error.status === 402 || error.status === 429)) throw error;
      return null;
    }
    this.addCredits("websites", body?.data?.metadata?.creditsUsed);
    const finalUrl = httpsUrl(body?.data?.metadata?.url) || httpsUrl(site);
    if (!finalUrl || isLinkedIn(finalUrl) || SOCIAL.test(hostOf(finalUrl))) return null;
    const markdown = typeof body?.data?.markdown === "string" ? body.data.markdown : "";
    const plain = markdown.replace(/!\[[^\]]*\]\([^)]*\)/g, " ").replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/[#*_>`|]/g, " ");
    const facts: RawFact[] = [];
    const description = text(plain, DESCRIPTION_CHARS);
    if (description) facts.push({ kind: "description", label: "What its website says", value: description, sourceUrl: finalUrl });
    const domain = hostOf(finalUrl);
    const email = (markdown.match(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi) ?? [])
      .find((address) => {
        const [mailbox, at] = address.toLowerCase().split("@");
        return ROLE_MAILBOX.test(mailbox) && (at === domain || at.endsWith(`.${domain}`));
      });
    if (email) facts.push({ kind: "business-email", label: "Business email (website)", value: email.toLowerCase(), sourceUrl: finalUrl });
    if (!facts.length) return null;
    const region: RawPage["region"] = brief.region === "uk" ? ["uk"] : [brief.region, "uk"];
    return {
      url: finalUrl, sourceName: domain, sourceType: "business-website", published: true,
      businessKey: `maps:${text(place.feature_id, 200)}`, entityType: check.register === "registered" ? "company" : "unregistered",
      region, town: townFrom(place), facts, register: check.register, size: check.size ?? undefined,
    };
  }
}

// The business's own website from its Maps listing: never LinkedIn or a social profile.
function ownWebsite(place: Place): string {
  const site = text(place.website, 2048);
  if (!site) return "";
  try { new URL(site); } catch { return ""; }
  return isLinkedIn(site) || SOCIAL.test(hostOf(site)) ? "" : site;
}

