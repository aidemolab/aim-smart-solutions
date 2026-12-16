// Score: the scoring interface. Kept apart from the provider: the provider only gathers data,
// and a separate, cheaper model scores and filters. The model is NOT decided, so only the
// sample rules scorer exists. It makes no network call.

import type { Brief, Business, ScoreReason, ScoredBusiness } from "./types.ts";

export interface Scorer {
  readonly id: string;
  readonly live: boolean;
  score(business: Business, brief: Brief): Promise<ScoredBusiness>;
}

const words = (text: string) =>
  text.toLowerCase().split(/[^a-z]+/).filter((w) => w.length > 3 && !["with", "that", "they", "need", "their", "them", "have", "good", "from", "more"].includes(w));

// Plain rules, so every point can be explained and traced to a sourced fact.
export class SampleRulesScorer implements Scorer {
  readonly id = "sample-rules";
  readonly live = false;
  async score(business: Business, brief: Brief): Promise<ScoredBusiness> {
    const reasons: ScoreReason[] = [];
    const fact = (kind: string) => business.facts.find((f) => f.kind === kind);
    const text = (kinds: string[]) => business.facts.filter((f) => kinds.includes(f.kind)).map((f) => f.value).join(" ").toLowerCase();

    const sectorWords = words(brief.sector);
    const sectorText = text(["sector", "services", "description", "name"]);
    const sectorHit = sectorWords.find((w) => sectorText.includes(w.replace(/s$/, "")));
    const sectorFact = fact("sector") ?? fact("services");
    if (sectorHit) reasons.push({ points: 45, text: `Matches the sector you asked for (“${sectorHit}”)`, sourceUrl: sectorFact?.sourceUrl });

    const fitWords = words(brief.idealCustomer);
    const fitText = text(["description", "services"]);
    const fitHits = fitWords.filter((w) => fitText.includes(w.replace(/s$/, ""))).slice(0, 3);
    if (fitHits.length) reasons.push({ points: Math.min(20, fitHits.length * 8), text: `Description fits your ideal customer (${fitHits.join(", ")})`, sourceUrl: (fact("description") ?? fact("services"))?.sourceUrl });

    const website = fact("website");
    if (website) reasons.push({ points: 10, text: "Has its own website", sourceUrl: website.sourceUrl });
    const contact = fact("business-phone") ?? fact("business-email");
    if (contact) reasons.push({ points: 15, text: "Publishes a business phone number or email", sourceUrl: contact.sourceUrl });
    const status = fact("company-status");
    if (status && /active/i.test(status.value)) reasons.push({ points: 10, text: "Listed as active on the register", sourceUrl: status.sourceUrl });

    const score = Math.min(100, reasons.reduce((sum, r) => sum + r.points, 0));
    return { ...business, score, reasons };
  }
}
