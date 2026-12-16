// Prospect Finder page "Run": the brief goes to the prospect-finder-run edge function. Tested with a
// MOCKED fetch only: no real Supabase, Firecrawl or OpenRouter call is made, and no live search runs.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { fileURLToPath } from "node:url";

const SUPABASE_URL = "https://project-ref-not-real.supabase.co";
const ANON = "anon-key-not-real";
process.env.NEXT_PUBLIC_SUPABASE_URL = SUPABASE_URL;
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = ANON;

const { runProspectFinder } = await import("../app/prospect-finder/run-client.ts");
const { DEFAULTS } = await import("../supabase/functions/_shared/prospect-finder/settings.ts");
const { SAMPLE_BRIEF } = await import("../supabase/functions/_shared/prospect-finder/sample-data.ts");

const root = fileURLToPath(new URL("../", import.meta.url));
const brief = { ...SAMPLE_BRIEF, region: "greater-manchester" };
const settings = { ...DEFAULTS, enabled: true };

// Answers every request with `status` and `body`, and records it.
function mockFetch(status, body) {
  const calls = [];
  globalThis.fetch = async (url, init) => {
    calls.push({ url, init, body: JSON.parse(init.body) });
    return { ok: status >= 200 && status < 300, status, json: async () => body };
  };
  return calls;
}
const liveResult = { brief, mode: "live", startedAt: "2026-12-16T12:00:00.000Z", suggestions: [], belowThreshold: [], dropped: [], stages: [{ stage: "Search", count: 4 }] };

test("Run posts the brief to prospect-finder-run with the anon key and the Turnstile token, and shows its result", async () => {
  const calls = mockFetch(200, { ok: true, runId: "r1", result: liveResult });
  const outcome = await runProspectFinder(brief, "turnstile-token", settings);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, `${SUPABASE_URL}/functions/v1/prospect-finder-run`);
  assert.equal(calls[0].init.method, "POST");
  assert.equal(calls[0].init.headers.Authorization, `Bearer ${ANON}`);
  assert.equal(calls[0].init.headers.apikey, ANON);
  assert.equal(calls[0].body.turnstileToken, "turnstile-token");
  assert.equal(calls[0].body.sector, brief.sector);
  assert.equal(calls[0].body.region, "greater-manchester");
  assert.equal(calls[0].body.website, "", "the honeypot is sent empty");
  assert.deepEqual(outcome, { kind: "result", result: liveResult });
});

test("the function's plain messages are shown as they are", async () => {
  const cases = [
    [429, { ok: false, code: "daily-limit", message: "Prospect Finder has reached today's limit for live searches. Please try again tomorrow." }, false],
    [429, { ok: false, code: "limit", message: "You can run Prospect Finder once a day. Please try again tomorrow." }, true],
    [403, { ok: false, code: "captcha", message: "Please complete the security check and try again." }, false],
    [502, { ok: false, code: "search", message: "The search could not be done. Please try again tomorrow." }, false],
  ];
  for (const [status, body, used] of cases) {
    mockFetch(status, body);
    assert.deepEqual(await runProspectFinder(brief, "t", settings), { kind: "message", messages: [body.message], used });
  }
});

test("a 404 (function switched off) falls back to the sample run, labelled as sample data", async () => {
  const calls = mockFetch(404, { ok: false, message: "Not found." });
  const outcome = await runProspectFinder(brief, "t", settings);
  assert.equal(calls.length, 1);
  assert.equal(outcome.kind, "result");
  assert.equal(outcome.result.mode, "sample");
  assert.ok(outcome.result.suggestions.length > 0);
});

test("with no Supabase settings in the build, nothing is called and the sample run is used", async () => {
  const saved = process.env.NEXT_PUBLIC_SUPABASE_URL;
  delete process.env.NEXT_PUBLIC_SUPABASE_URL;
  try {
    const calls = mockFetch(200, {});
    const outcome = await runProspectFinder(brief, "t", settings);
    assert.equal(calls.length, 0);
    assert.equal(outcome.result.mode, "sample");
  } finally {
    process.env.NEXT_PUBLIC_SUPABASE_URL = saved;
  }
});

test("the page labels sample runs and has no keys in it", () => {
  const app = readFileSync(`${root}app/prospect-finder/ProspectFinderApp.tsx`, "utf8");
  assert.match(app, /result\?\.mode === "sample" && <p className="pf-sample"><strong>Sample data<\/strong>/);
  assert.match(app, /<Turnstile /);
  assert.doesNotMatch(app, /SampleSearchProvider|SampleRulesScorer/, "the page must not run the sample pipeline itself");
  for (const file of ["app/prospect-finder/ProspectFinderApp.tsx", "app/prospect-finder/run-client.ts"]) {
    assert.doesNotMatch(readFileSync(`${root}${file}`, "utf8"), /FIRECRAWL_API_KEY|OPENROUTER_API_KEY|SERVICE_ROLE|api\.firecrawl\.dev|openrouter\.ai/i, `${file} must hold no keys or provider calls`);
  }
  const workflow = readFileSync(`${root}.github/workflows/pages.yml`, "utf8");
  assert.match(workflow, /NEXT_PUBLIC_PROSPECT_FINDER: \$\{\{ vars\.NEXT_PUBLIC_PROSPECT_FINDER \}\}/);
});
