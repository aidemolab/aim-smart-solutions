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
  includeSoleTraders: boolean;
};

// Where a page came from. Only these source types are read; anything else is dropped.
export type SourceType = "business-website" | "companies-register" | "business-directory" | "social-profile" | "other";

// What a page says the subject is. Only businesses are kept.
export type EntityType = "company" | "partnership" | "sole-trader" | "person" | "unknown";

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
  soleTrader: boolean; // flagged: the details may relate to one person, so review with care
  facts: Fact[];
  sources: { url: string; name: string }[];
};

export type ScoreReason = { points: number; text: string; sourceUrl?: string };

// `excluded` is set when the scorer finds the business breaks a rule (for example the model says
// it is not a business, or not in the client's area). The pipeline drops it and records why.
export type ScoredBusiness = Business & { score: number; reasons: ScoreReason[]; excluded?: string };

export type Dropped = { what: string; reason: string };

export type StageCount = { stage: "Search" | "Read" | "Score" | "Suggest"; count: number };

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
