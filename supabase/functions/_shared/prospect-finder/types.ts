// Prospect Finder: shared types. Plain TypeScript with no runtime imports, so the same files run
// in the website (Next.js), in the Supabase edge functions (Deno) and in the tests (Node).
//
// Flow: Brief -> Search -> Read -> Score -> Suggest -> Review -> Follow up.
// The app suggests businesses; the owner reviews them and makes contact. The app never sends messages.

export type RegionId = "greater-manchester" | "uk";

// What the founding client asks for.
export type Brief = {
  sector: string; // the kind of business they want as customers, e.g. "letting agents"
  idealCustomer: string; // a sentence on what makes a good fit
  region: RegionId;
  maxResults: number;
  // Which businesses to keep (Alaa, 16 Dec 2026). See BUSINESS_TYPES in settings.ts.
  businessType: BusinessType;
  // Optional town or area within the region, e.g. "Bolton". Live search looks there.
  town?: string;
};

export type BusinessType = "solo" | "micro" | "small" | "any";

// What the Companies House check found. "not-found" is shown as "Not on Companies House", never
// as a fact about the business: it is probably a sole trader or partnership, but not proven.
export type RegisterStatus = "registered" | "not-found" | "not-checked";
// From the Companies House accounts category when the record shows it; otherwise "not-known".
export type CompanySize = "micro" | "small" | "not-known";

// Where a page came from. Only these source types are read; anything else is dropped.
export type SourceType = "business-website" | "companies-register" | "business-directory" | "social-profile" | "other";

// What a page says the subject is. Only businesses are kept.
// "unregistered": a business not found on Companies House (probably a sole trader or partnership).
export type EntityType = "company" | "partnership" | "sole-trader" | "unregistered" | "person" | "unknown";

// One fact as the reader found it, before the guardrails.
export type RawFact = {
  kind: string; // see FACT_KINDS in guardrails.ts; anything else is dropped
  label: string;
  value: string;
  sourceUrl?: string;
};

// One page the search step returned (in sample mode, from sample-data.ts).
export type RawPage = {
  url: string;
  sourceName: string;
  sourceType: SourceType;
  published: boolean; // the details are published by the business itself or a public register
  businessKey: string; // groups pages about the same business
  entityType: EntityType;
  region: RegionId[]; // the regions the business is in ("uk" always included for UK businesses)
  town: string;
  facts: RawFact[];
  // Set by the live search from the Companies House check. Sample pages leave them out, and the
  // reader works them out from entityType (a company is registered; anything else is not).
  register?: RegisterStatus;
  size?: CompanySize;
};

// A fact that passed the guardrails: it always carries a source link.
export type Fact = {
  kind: string;
  label: string;
  value: string;
  sourceUrl: string;
  sourceName: string;
};

export type Business = {
  key: string;
  name: string;
  town: string;
  entityType: Exclude<EntityType, "person" | "unknown">;
  // A plain label that follows the business type chosen: true only when the brief asked for solo
  // traders. It never switches on by default.
  soleTrader: boolean;
  register: RegisterStatus;
  size: CompanySize | null; // null when it does not apply (not a registered company)
  facts: Fact[];
  sources: { url: string; name: string }[];
};

export type ScoreReason = { points: number; text: string; sourceUrl?: string };

// `excluded` is set when the scorer finds the business breaks a rule (for example the model says
// it is not a business, or not in the client's area). The pipeline drops it and records why.
export type ScoredBusiness = Business & { score: number; reasons: ScoreReason[]; excluded?: string };

export type Dropped = { what: string; reason: string };

export type StageCount = { stage: "Search" | "Read" | "Score" | "Suggest"; count: number };

// Credits a live run used, by source, as Firecrawl reported them.
export type CreditsBySource = { maps: number; companiesHouse: number; websites: number };

export type RunResult = {
  brief: Brief;
  mode: "sample" | "live";
  startedAt: string;
  suggestions: ScoredBusiness[];
  belowThreshold: ScoredBusiness[];
  dropped: Dropped[];
  stages: StageCount[];
};

// What the owner decides on the Review screen.
export type ReviewDecision = "approved" | "rejected";

// The owner's own follow-up, recorded by the owner. The app never contacts anyone.
export type PipelineStage = "to-contact" | "contacted" | "in-conversation" | "won" | "not-now";
