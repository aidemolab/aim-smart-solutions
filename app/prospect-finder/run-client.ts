// Prospect Finder "Run": sends the brief to the deployed prospect-finder-run edge function, the
// same way the site's other forms call their functions (anon key + Cloudflare Turnstile token,
// through callFunction). No other key is ever in the browser: Firecrawl and OpenRouter are called
// by the function, server-side.
//
// Fallback: if the function answers 404 (switched off) or the build has no Supabase settings, the
// run happens in the browser on the fictional sample data, and the result says mode "sample" so
// the page labels it "Sample data". Any other answer (the daily limit, the visitor's run already
// used today, a failed check or an error) is shown as the function's own plain message.

import { callFunction, functionsConfigured, HONEYPOT_FIELD, NETWORK_ERROR_MESSAGE } from "../../lib/supabase-functions.ts";
import { BriefError, runPipeline } from "../../supabase/functions/_shared/prospect-finder/pipeline.ts";
import { SampleSearchProvider } from "../../supabase/functions/_shared/prospect-finder/provider.ts";
import { SampleRulesScorer } from "../../supabase/functions/_shared/prospect-finder/scoring.ts";
import type { ProspectFinderSettings } from "../../supabase/functions/_shared/prospect-finder/settings.ts";
import type { Brief, RunResult } from "../../supabase/functions/_shared/prospect-finder/types.ts";

export type RunOutcome =
  | { kind: "result"; result: RunResult }
  // A plain message to show as it is. `used` is true when the visitor has used today's run.
  | { kind: "message"; messages: string[]; used: boolean };

const isRunResult = (value: unknown): value is RunResult => {
  const r = value as RunResult | null;
  return Boolean(r && typeof r === "object" && Array.isArray(r.suggestions) && Array.isArray(r.stages) && r.brief);
};

async function sampleRun(brief: Brief, settings: ProspectFinderSettings): Promise<RunOutcome> {
  try {
    return { kind: "result", result: await runPipeline(brief, { provider: new SampleSearchProvider(), scorer: new SampleRulesScorer(), settings: { ...settings, mode: "sample", scorer: "sample" } }) };
  } catch (error) {
    return { kind: "message", messages: error instanceof BriefError ? error.problems : ["The run did not finish. Please try again."], used: false };
  }
}

export async function runProspectFinder(brief: Brief, turnstileToken: string, settings: ProspectFinderSettings): Promise<RunOutcome> {
  if (!functionsConfigured()) return sampleRun(brief, settings);

  const { status, result } = await callFunction("prospect-finder-run", { ...brief, turnstileToken, [HONEYPOT_FIELD]: "" });
  if (status === 404) return sampleRun(brief, settings);
  if (status === 0) return { kind: "message", messages: [NETWORK_ERROR_MESSAGE], used: false };
  if (result?.ok && isRunResult(result.result)) return { kind: "result", result: result.result };

  const message = typeof result?.message === "string" && result.message ? result.message : "The run did not finish. Please try again.";
  // "limit" is the function's one-run-per-visitor-per-day answer.
  return { kind: "message", messages: [message], used: result?.code === "limit" };
}
