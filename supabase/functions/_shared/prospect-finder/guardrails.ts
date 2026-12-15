// Prospect Finder guardrails, in code from day one. Every run passes through these:
//   1. Businesses only: people and unknown subjects are dropped.
//   2. Published contact details only: contacts must come from a published business source.
//   3. Sole traders are flagged, so the owner reviews them with care.
//   4. Anything personal is dropped (personal names, home addresses, personal emails and so on).
//   5. No LinkedIn data: LinkedIn pages and links are dropped before they are read.
//   6. No AI cold-calling and no sending: the app has no way to contact anyone (see NEVER).
//   7. One run per visitor per day (canRunToday in the browser; pf_run_claim in the database).
//   8. A source link on every fact: a fact without an https source link is dropped.

import type { Brief, Business, Dropped, Fact, RawFact, RawPage, RegionId } from "./types.ts";

// The only facts the app keeps. Anything else the reader finds is dropped.
export const FACT_KINDS = [
  "name", "sector", "services", "town", "website", "business-phone", "business-email",
  "description", "opening-hours", "registered-office", "company-status",
] as const;

// Contact facts: kept only when the business itself or a public register published them.
export const CONTACT_KINDS = ["business-phone", "business-email", "website"] as const;

// Personal details: always dropped, whatever the source.
export const PERSONAL_KINDS = [
  "personal-name", "personal-phone", "personal-email", "home-address", "date-of-birth",
  "personal-social", "photo", "director-name",
] as const;

// Free webmail addresses usually belong to a person, so they are treated as personal.
const WEBMAIL = /@(gmail|googlemail|hotmail|outlook|live|yahoo|icloud|me|aol|btinternet|sky|virginmedia|talktalk)\.[a-z.]+$/i;

const SOURCE_TYPES = ["business-website", "companies-register", "business-directory"];

export function isLinkedIn(url: string | undefined): boolean {
  if (!url) return false;
  try {
    const host = new URL(url).hostname.toLowerCase();
    return host === "linkedin.com" || host.endsWith(".linkedin.com") || host === "lnkd.in";
  } catch {
    return /linkedin\.com|lnkd\.in/i.test(url);
  }
}

const isHttps = (url: string | undefined): url is string => {
  if (!url) return false;
  try { return new URL(url).protocol === "https:"; } catch { return false; }
};

// Briefs must describe businesses. Briefs aimed at people, or at LinkedIn, are refused.
const PERSONAL_TARGET = /\b(individuals?|people|persons?|consumers?|homeowners?|tenants?|patients?|members of the public|home address(es)?|linkedin)\b/i;

export function checkBrief(brief: Brief): string[] {
  const problems: string[] = [];
  const sector = brief.sector.trim();
  if (sector.length < 3 || sector.length > 80) problems.push("Describe the kind of business you want to find, in 3 to 80 characters.");
  if (brief.idealCustomer.trim().length > 300) problems.push("Keep the ideal customer to 300 characters or fewer.");
  if (PERSONAL_TARGET.test(`${brief.sector} ${brief.idealCustomer}`)) {
    problems.push("Prospect Finder only looks for businesses, and never uses LinkedIn. Describe the kind of business you want, not people.");
  }
  if (brief.region !== "greater-manchester" && brief.region !== "uk") problems.push("Choose a region.");
  if (!Number.isInteger(brief.maxResults) || brief.maxResults < 1 || brief.maxResults > 10) problems.push("Ask for between 1 and 10 suggestions.");
  return problems;
}

// One fact: keep it, or say why it was dropped.
function checkFact(fact: RawFact, page: RawPage): { keep: Fact } | { drop: string } {
  const kind = fact.kind;
  if ((PERSONAL_KINDS as readonly string[]).includes(kind)) return { drop: "personal detail removed" };
  if (!(FACT_KINDS as readonly string[]).includes(kind)) return { drop: "not a detail Prospect Finder keeps" };
  const sourceUrl = fact.sourceUrl ?? page.url;
  if (!isHttps(sourceUrl)) return { drop: "no source link" };
  if (isLinkedIn(sourceUrl)) return { drop: "LinkedIn data is not used" };
  if (kind === "business-email" && WEBMAIL.test(fact.value.trim())) return { drop: "personal email address removed" };
  if ((CONTACT_KINDS as readonly string[]).includes(kind) && !page.published) return { drop: "contact detail not published by the business" };
  return { keep: { kind, label: fact.label, value: fact.value.trim(), sourceUrl, sourceName: page.sourceName } };
}

// Read + guardrails: turns search results into businesses, dropping what the rules do not allow.
export function readAndFilter(pages: RawPage[], region: RegionId, includeSoleTraders: boolean): { businesses: Business[]; dropped: Dropped[] } {
  const dropped: Dropped[] = [];
  const groups = new Map<string, RawPage[]>();
  for (const page of pages) {
    if (isLinkedIn(page.url)) { dropped.push({ what: page.sourceName, reason: "LinkedIn data is not used" }); continue; }
    if (!SOURCE_TYPES.includes(page.sourceType)) { dropped.push({ what: page.sourceName, reason: "not a business source (social profile or other)" }); continue; }
    if (!isHttps(page.url)) { dropped.push({ what: page.sourceName, reason: "no source link" }); continue; }
    groups.set(page.businessKey, [...(groups.get(page.businessKey) ?? []), page]);
  }

  const businesses: Business[] = [];
  for (const [key, group] of groups) {
    const entity = group.find((p) => p.entityType !== "unknown")?.entityType ?? "unknown";
    const label = group[0].facts.find((f) => f.kind === "name")?.value ?? key;
    if (entity === "person") { dropped.push({ what: "A private individual", reason: "businesses only: people are never suggested" }); continue; }
    if (entity === "unknown") { dropped.push({ what: label, reason: "could not confirm it is a business" }); continue; }
    if (!group.some((p) => p.region.includes(region))) { dropped.push({ what: label, reason: "outside the chosen region" }); continue; }
    const soleTrader = entity === "sole-trader";
    if (soleTrader && !includeSoleTraders) { dropped.push({ what: label, reason: "sole trader (left out by the brief)" }); continue; }

    const facts: Fact[] = [];
    for (const page of group) {
      for (const raw of page.facts) {
        const result = checkFact(raw, page);
        if ("keep" in result) facts.push(result.keep);
        else dropped.push({ what: `${label}: ${raw.label}`, reason: result.drop });
      }
    }
    const name = facts.find((f) => f.kind === "name")?.value;
    if (!name) { dropped.push({ what: label, reason: "no sourced name left after the checks" }); continue; }
    const sources = [...new Map(facts.map((f) => [f.sourceUrl, { url: f.sourceUrl, name: f.sourceName }])).values()];
    businesses.push({ key, name, town: group[0].town, entityType: entity, soleTrader, facts, sources });
  }
  return { businesses, dropped };
}

// Final check before anything is shown: every fact has an https source link and nothing personal
// or from LinkedIn got through. Throws, so a bug can never show an unsourced fact.
export function assertSafe(businesses: Business[]): void {
  for (const business of businesses) {
    for (const fact of business.facts) {
      if (!isHttps(fact.sourceUrl)) throw new Error(`Unsourced fact on ${business.name}`);
      if (isLinkedIn(fact.sourceUrl)) throw new Error(`LinkedIn fact on ${business.name}`);
      if ((PERSONAL_KINDS as readonly string[]).includes(fact.kind)) throw new Error(`Personal fact on ${business.name}`);
    }
  }
}

// One run per visitor per day, for the browser (the edge function enforces it in the database).
export const RUN_KEY = "aim-pf-last-run";
export function canRunToday(lastRunIso: string | null, now: Date = new Date()): boolean {
  if (!lastRunIso) return true;
  const last = new Date(lastRunIso);
  return Number.isNaN(last.getTime()) || last.toISOString().slice(0, 10) !== now.toISOString().slice(0, 10);
}
