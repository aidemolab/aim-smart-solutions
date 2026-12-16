// Turns the client's brief into a short list of typed questions about one business, in the shape
// OpenRouter's Decisions endpoint takes (POST /api/v1/decisions):
//   noul  -> the probability (0 to 1) that a condition is true
//   score -> an expected level from 0 to N-1 over ordered criteria, lowest first
// Question keys use only letters, digits and underscores (1 to 64 characters), which every
// Decisions model accepts.

import type { Brief, Business } from "./types.ts";
import { REGIONS } from "./settings.ts";

export type DecisionQuestion =
  | { type: "noul"; instructions: string; criteria: { true: string; false: string } }
  | { type: "score"; instructions: string; criteria: string[] };

// The levels for "does it fit the brief", lowest first. The scorer turns the level into points.
export const FIT_LEVELS = [
  "Not a fit: a different kind of business from the one asked for",
  "Weak fit: related, but unlikely to need what the client offers",
  "Possible fit: the right kind of business, little sign of the need",
  "Good fit: the right kind of business with a clear sign of the need",
  "Strong fit: closely matches the kind of business and the ideal customer described",
];

export const QUESTION_KEYS = ["is_business", "in_area", "fits_brief", "has_published_contact"] as const;
export type QuestionKey = (typeof QUESTION_KEYS)[number];

export function briefToQuestions(brief: Brief): Record<QuestionKey, DecisionQuestion> {
  const area = REGIONS[brief.region].label;
  const fit = brief.idealCustomer.trim() ? ` A good fit: ${brief.idealCustomer.trim()}` : "";
  return {
    is_business: {
      type: "noul",
      instructions: "Is this a business (a company, a partnership or a sole trader trading as a business), and not a private individual?",
      criteria: {
        true: "The facts describe a trading business with its own name, services or premises.",
        false: "The facts describe a private person, a household, or something that is not a business.",
      },
    },
    in_area: {
      type: "noul",
      instructions: brief.region === "uk"
        ? "Is this business based in the United Kingdom?"
        : `Is this business based in, or does it serve, ${area}?`,
      criteria: {
        true: `The town or address in the facts is in ${area === "UK-wide" ? "the United Kingdom" : area}.`,
        false: "The town or address in the facts is somewhere else, or the facts do not say.",
      },
    },
    fits_brief: {
      type: "score",
      instructions: `The client wants customers who are: ${brief.sector.trim()}.${fit} How well does this business fit?`,
      criteria: FIT_LEVELS,
    },
    has_published_contact: {
      type: "noul",
      instructions: "Do the facts include a business contact route (website, business phone or business email) published by the business itself?",
      criteria: {
        true: "At least one website, business phone number or business email appears in the facts.",
        false: "No business contact route appears in the facts.",
      },
    },
  };
}

// What the model sees about one business: only facts that already passed the guardrails, each
// with its source link. Nothing personal or from LinkedIn can reach this point (assertSafe).
export function businessState(business: Business) {
  return {
    name: business.name,
    town: business.town,
    entity_type: business.entityType,
    // A label from the Companies House check, not a fact: "not-found" means probably not a company.
    companies_house: business.register,
    facts: business.facts.map((f) => ({ detail: f.label, value: f.value, source: f.sourceUrl })),
  };
}
