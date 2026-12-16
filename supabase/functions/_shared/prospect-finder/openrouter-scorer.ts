// Score step with OpenRouter's Decisions endpoint (Gemini Decision 1 by default; the model id comes
// from settings.ts only). Implements the same Scorer interface as the sample scorer.
//
// Safety:
//   * This file never reads a key or calls the network by itself. The edge function passes in the
//     key (from the OPENROUTER_API_KEY secret) and the function that sends the request. The
//     browser never builds this scorer, so the key cannot reach browser code.
//   * The key is never logged, returned or put in an error message.
//   * A refusal, a missing answer or an unexpected answer type counts as "not answered", never as a
//     pass: the business is dropped rather than suggested on a guess.
//   * Guardrails run before scoring (only sourced, non-personal, non-LinkedIn facts are sent) and
//     the rules are checked again on what the model sends back.

import type { Brief, Business, ScoreReason, ScoredBusiness } from "./types.ts";
import type { Scorer } from "./scoring.ts";
import type { ScoringModel } from "./settings.ts";
import { briefToQuestions, businessState, FIT_LEVELS, type QuestionKey } from "./questions.ts";

export const DECISIONS_URL = "https://openrouter.ai/api/v1/decisions";

// Sends the request. The edge function passes the platform's fetch; tests pass a mock.
export type Send = (url: string, init: { method: "POST"; headers: Record<string, string>; body: string }) => Promise<{
  ok: boolean;
  status: number;
  json(): Promise<unknown>;
}>;

export class ScoringError extends Error {
  status: number;
  constructor(message: string, status = 0) {
    super(message);
    this.status = status;
  }
}

type NoulAnswer = { type: "noul"; noul: number };
type ScoreAnswer = { type: "score"; score: number };

const noul = (answer: unknown): number | null => {
  const a = answer as NoulAnswer | undefined;
  return a?.type === "noul" && typeof a.noul === "number" && a.noul >= 0 && a.noul <= 1 ? a.noul : null;
};
const level = (answer: unknown): number | null => {
  const a = answer as ScoreAnswer | undefined;
  return a?.type === "score" && typeof a.score === "number" && a.score >= 0 && a.score <= FIT_LEVELS.length - 1 ? a.score : null;
};

// Points out of 100: fit 70, area 15, published contact 15. Gates drop the business outright.
export const POINTS = { fit: 70, area: 15, contact: 15 } as const;
export const GATE = 0.5;

export class OpenRouterDecisionsScorer implements Scorer {
  readonly id = "openrouter";
  readonly live = true;
  private readonly apiKey: string;
  private readonly model: ScoringModel;
  private readonly send: Send;

  constructor(options: { apiKey: string; model: ScoringModel; send: Send }) {
    if (!options.apiKey) throw new ScoringError("Scoring is not set up.");
    this.apiKey = options.apiKey;
    this.model = options.model;
    this.send = options.send;
  }

  async score(business: Business, brief: Brief): Promise<ScoredBusiness> {
    const response = await this.send(DECISIONS_URL, {
      method: "POST",
      headers: { Authorization: `Bearer ${this.apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model: this.model, state: businessState(business), questions: briefToQuestions(brief) }),
    });
    // Status only: the error body is never logged or passed on, in case it echoes the request.
    if (!response.ok) throw new ScoringError(`Scoring request failed (${response.status}).`, response.status);

    const data = (await response.json()) as { answers?: Record<string, unknown> };
    const answers = (data && typeof data === "object" ? data.answers : undefined) ?? {};
    const get = (key: QuestionKey) => answers[key];

    const isBusiness = noul(get("is_business"));
    const inArea = noul(get("in_area"));
    const fit = level(get("fits_brief"));
    const contact = noul(get("has_published_contact"));

    const base = { ...business, score: 0, reasons: [] as ScoreReason[] };
    if (isBusiness === null) return { ...base, excluded: "the model did not confirm it is a business" };
    if (isBusiness < GATE) return { ...base, excluded: "businesses only: the model judged this is not a business" };
    if (inArea === null) return { ...base, excluded: "the model did not confirm it is in the chosen area" };
    if (inArea < GATE) return { ...base, excluded: "outside the chosen region (model check)" };
    if (fit === null) return { ...base, excluded: "the model did not score how well it fits the brief" };

    const source = (...kinds: string[]) => business.facts.find((f) => kinds.includes(f.kind))?.sourceUrl ?? business.facts[0]?.sourceUrl;
    const reasons: ScoreReason[] = [];
    const fitPoints = Math.round((fit / (FIT_LEVELS.length - 1)) * POINTS.fit);
    reasons.push({ points: fitPoints, text: `Fit with your brief: ${FIT_LEVELS[Math.round(fit)].split(":")[0].toLowerCase()}`, sourceUrl: source("sector", "services", "description") });
    reasons.push({ points: Math.round(inArea * POINTS.area), text: "In your chosen area", sourceUrl: source("town", "registered-office", "name") });
    if (contact !== null && contact >= GATE) {
      reasons.push({ points: Math.round(contact * POINTS.contact), text: "Publishes a business contact route", sourceUrl: source("website", "business-phone", "business-email") });
    }
    const score = Math.min(100, reasons.reduce((sum, r) => sum + r.points, 0));
    return { ...base, score, reasons };
  }
}
