// Prospect Finder live search with Firecrawl, tested with MOCKED responses only. Any real network
// call fails the test: global fetch is replaced below. Nothing is spent.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { runPipeline } from "../supabase/functions/_shared/prospect-finder/pipeline.ts";
import { FIRECRAWL_SEARCH_URL, FirecrawlSearchProvider, LiveLimitError, SampleSearchProvider, SearchError } from "../supabase/functions/_shared/prospect-finder/provider.ts";
import { DEFAULTS, readSettings } from "../supabase/functions/_shared/prospect-finder/settings.ts";
import { SampleRulesScorer } from "../supabase/functions/_shared/prospect-finder/scoring.ts";
import { OpenRouterDecisionsScorer } from "../supabase/functions/_shared/prospect-finder/openrouter-scorer.ts";
import { SAMPLE_BRIEF } from "../supabase/functions/_shared/prospect-finder/sample-data.ts";

globalThis.fetch = () => { throw new Error("A real network call was attempted in a test"); };

const root = fileURLToPath(new URL("../", import.meta.url));
const FAKE_KEY = "fc-test-key-not-real";
const brief = { ...SAMPLE_BRIEF, region: "greater-manchester" };
const liveSettings = { ...DEFAULTS, mode: "live", scorer: "openrouter" };

const result = (url, title, description = "Letting agent in Salford managing rental homes.") =>
  ({ url, title, description, markdown: `# ${title}\n\n${description}`, metadata: { url, sourceURL: url, title, statusCode: 200 } });

// A mock Firecrawl: records every request and answers with `web` results.
function mockFirecrawl(web, { status = 200, creditsUsed = 12 } = {}) {
  const calls = [];
  const send = async (url, init) => {
    calls.push({ url, init, body: JSON.parse(init.body) });
    return { ok: status >= 200 && status < 300, status, json: async () => (status === 200 ? { success: true, data: { web }, creditsUsed, id: "search-mock" } : { success: false, error: "mock error" }) };
  };
  return { send, calls };
}
const claimOk = async () => "ok";
const providerWith = (send, { maxResults = 10, claimLiveRun = claimOk } = {}) => new FirecrawlSearchProvider({ apiKey: FAKE_KEY, maxResults, send, claimLiveRun });

// A mock OpenRouter that says yes to everything, so the live pipeline can run end to end.
const yesScorer = () => new OpenRouterDecisionsScorer({
  apiKey: "or-test-key-not-real", model: DEFAULTS.scoringModel,
  send: async () => ({ ok: true, status: 200, json: async () => ({ answers: { is_business: { type: "noul", noul: 0.95 }, in_area: { type: "noul", noul: 0.9 }, fits_brief: { type: "score", score: 3.5 }, has_published_contact: { type: "noul", noul: 0.9 } } }) }),
});

test("request: POST /v2/search with the key as a Bearer header, page content in the same call, LinkedIn excluded", async () => {
  const { send, calls } = mockFirecrawl([result("https://salford-lettings.example.co.uk/", "Salford Lettings")]);
  await providerWith(send, { maxResults: 7 }).search(brief);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, FIRECRAWL_SEARCH_URL);
  assert.equal(FIRECRAWL_SEARCH_URL, "https://api.firecrawl.dev/v2/search");
  assert.equal(calls[0].init.method, "POST");
  assert.equal(calls[0].init.headers.Authorization, `Bearer ${FAKE_KEY}`);
  const body = calls[0].body;
  assert.match(body.query, /letting agents/);
  assert.match(body.query, /Greater Manchester/);
  assert.equal(body.limit, 7);
  assert.deepEqual(body.scrapeOptions.formats, ["markdown"]);
  assert.ok(body.excludeDomains.includes("linkedin.com") && body.excludeDomains.includes("lnkd.in"), "LinkedIn must be excluded before anything is fetched");
});

test("LinkedIn URLs are dropped and never become pages", async () => {
  const { send } = mockFirecrawl([
    result("https://www.linkedin.com/company/some-agent", "Some Agent | LinkedIn"),
    result("https://uk.linkedin.com/in/a-person", "A Person"),
    result("https://lnkd.in/abc", "Short link"),
    result("https://redirects.example.co.uk/", "Redirects", "x"),
    result("https://salford-lettings.example.co.uk/", "Salford Lettings"),
  ]);
  // A result whose final URL is LinkedIn is dropped too.
  const pages = await providerWith(send).search(brief);
  assert.deepEqual(pages.map((p) => p.url), ["https://redirects.example.co.uk/", "https://salford-lettings.example.co.uk/"]);
  const withRedirect = mockFirecrawl([{ ...result("https://redirects.example.co.uk/", "Redirects"), metadata: { url: "https://www.linkedin.com/company/x" } }]);
  assert.deepEqual(await providerWith(withRedirect.send).search(brief), []);
});

test("every page carries its source URL on every fact, and the provider reports results and credits", async () => {
  const { send } = mockFirecrawl([result("https://salford-lettings.example.co.uk/", "Salford Lettings"), result("https://www.facebook.com/someagent", "Some Agent")], { creditsUsed: 4 });
  const provider = providerWith(send);
  const pages = await provider.search(brief);
  for (const page of pages) {
    assert.match(page.url, /^https:\/\//);
    for (const fact of page.facts) assert.equal(fact.sourceUrl, page.url);
  }
  assert.equal(pages.find((p) => p.sourceName === "facebook.com").sourceType, "social-profile", "social profiles are marked so the guardrails drop them");
  assert.deepEqual(provider.lastSearch, { results: 2, creditsUsed: 4 });
});

test("the result limit is respected: it is asked for, and never exceeded even if more come back", async () => {
  const web = Array.from({ length: 12 }, (_, i) => result(`https://agent-${i}.example.co.uk/`, `Agent ${i}`));
  const { send, calls } = mockFirecrawl(web);
  const pages = await providerWith(send, { maxResults: 3 }).search(brief);
  assert.equal(calls[0].body.limit, 3);
  assert.equal(pages.length, 3);
  // The setting comes from the secret, with the default when unset or not a whole number.
  assert.equal(readSettings({}).maxSearchResults, 10);
  assert.equal(readSettings({ PROSPECT_FINDER_MAX_RESULTS: "5" }).maxSearchResults, 5);
  assert.equal(readSettings({ PROSPECT_FINDER_MAX_RESULTS: "lots" }).maxSearchResults, 10);
  assert.equal(readSettings({ PROSPECT_FINDER_MAX_RESULTS: "0" }).maxSearchResults, 10);
  assert.equal(readSettings({ PROSPECT_FINDER_MAX_RESULTS: "500" }).maxSearchResults, 10);
});

test("the daily limit stops the run with a plain message and no Firecrawl call", async () => {
  const { send, calls } = mockFirecrawl([result("https://salford-lettings.example.co.uk/", "Salford Lettings")]);
  const provider = providerWith(send, { claimLiveRun: async () => "limit" });
  await assert.rejects(provider.search(brief), (error) => error instanceof LiveLimitError && /today's limit/.test(error.message));
  await assert.rejects(runPipeline(brief, { provider, scorer: yesScorer(), settings: liveSettings }), LiveLimitError);
  assert.equal(calls.length, 0, "Firecrawl was called after the daily limit was reached");
  // A claim that cannot be checked spends nothing either.
  await assert.rejects(providerWith(send, { claimLiveRun: async () => "unavailable" }).search(brief), SearchError);
  assert.equal(calls.length, 0);
  // The limit comes from the secret: default 3, and 0 stops live runs.
  assert.equal(readSettings({}).dailyLiveRuns, 3);
  assert.equal(readSettings({ PROSPECT_FINDER_DAILY_RUNS: "5" }).dailyLiveRuns, 5);
  assert.equal(readSettings({ PROSPECT_FINDER_DAILY_RUNS: "0" }).dailyLiveRuns, 0);
  assert.equal(readSettings({ PROSPECT_FINDER_DAILY_RUNS: "-1" }).dailyLiveRuns, 3);
});

test("a bad brief is refused before the daily run is claimed or Firecrawl is called", async () => {
  const { send, calls } = mockFirecrawl([]);
  let claims = 0;
  const provider = providerWith(send, { claimLiveRun: async () => { claims++; return "ok"; } });
  await assert.rejects(runPipeline({ ...brief, sector: "homeowners" }, { provider, scorer: yesScorer(), settings: liveSettings }), /businesses/);
  assert.equal(claims, 0);
  assert.equal(calls.length, 0);
});

test("a failed search reports the status only, never the key or the reply", async () => {
  const { send } = mockFirecrawl([], { status: 402 });
  await assert.rejects(providerWith(send).search(brief), (error) => error instanceof SearchError && error.status === 402 && !error.message.includes(FAKE_KEY));
  assert.throws(() => new FirecrawlSearchProvider({ apiKey: "", maxResults: 10, send, claimLiveRun: claimOk }), SearchError);
});

test("sample mode stays on when the source secret or the key is missing", () => {
  assert.equal(readSettings({}).mode, "sample");
  assert.equal(readSettings({ PROSPECT_FINDER_SOURCE: "live" }).mode, "sample", "no key: stays sample");
  assert.equal(readSettings({ PROSPECT_FINDER_SOURCE: "live", FIRECRAWL_API_KEY: "   " }).mode, "sample", "blank key: stays sample");
  assert.equal(readSettings({ FIRECRAWL_API_KEY: FAKE_KEY }).mode, "sample", "no source secret: stays sample");
  assert.equal(readSettings({ PROSPECT_FINDER_SOURCE: "yes", FIRECRAWL_API_KEY: FAKE_KEY }).mode, "sample");
  assert.equal(readSettings({ PROSPECT_FINDER_SOURCE: "live", FIRECRAWL_API_KEY: FAKE_KEY }).mode, "live");
  assert.ok(!JSON.stringify(readSettings({ PROSPECT_FINDER_SOURCE: "live", FIRECRAWL_API_KEY: FAKE_KEY })).includes(FAKE_KEY), "the key must not be kept in the settings");
});

test("sample mode still runs with no network, and live search is refused unless the settings choose it", async () => {
  const sample = await runPipeline(brief, { provider: new SampleSearchProvider(), scorer: new SampleRulesScorer(), settings: readSettings({ PROSPECT_FINDER_SOURCE: "live" }) });
  assert.equal(sample.mode, "sample");
  assert.ok(sample.suggestions.length > 0);
  const { send, calls } = mockFirecrawl([result("https://salford-lettings.example.co.uk/", "Salford Lettings")]);
  await assert.rejects(runPipeline(brief, { provider: providerWith(send), scorer: yesScorer(), settings: { ...DEFAULTS, scorer: "openrouter" } }), /Only sample mode/);
  // Live search needs the model to confirm each page is a business, so not with the sample scorer.
  await assert.rejects(runPipeline(brief, { provider: providerWith(send), scorer: new SampleRulesScorer(), settings: { ...DEFAULTS, mode: "live" } }), /Only sample mode/);
  assert.equal(calls.length, 0);
});

test("live run end to end on mocks: guardrails still apply and every suggestion is sourced", async () => {
  const { send, calls } = mockFirecrawl([
    result("https://www.linkedin.com/company/x", "X | LinkedIn"),
    result("https://salford-lettings.example.co.uk/", "Salford Lettings"),
    result("https://www.instagram.com/someagent", "Some Agent"),
  ]);
  const run = await runPipeline(brief, { provider: providerWith(send), scorer: yesScorer(), settings: liveSettings });
  assert.equal(calls.length, 1);
  assert.equal(run.mode, "live");
  assert.deepEqual(run.suggestions.map((b) => b.name), ["Salford Lettings"]);
  for (const b of run.suggestions) for (const f of b.facts) assert.match(f.sourceUrl, /^https:\/\//);
  assert.ok(run.dropped.some((d) => /not a business source/.test(d.reason)), "the social profile is dropped by the guardrails");
});

test("the run function reads the key server-side, logs live runs and checks the daily limit in the database", () => {
  const fn = readFileSync(`${root}supabase/functions/prospect-finder-run/index.ts`, "utf8");
  assert.match(fn, /Deno\.env\.get\("FIRECRAWL_API_KEY"\)/);
  assert.match(fn, /pf_live_run_claim/);
  assert.match(fn, /pf_live_run_finish/);
  assert.doesNotMatch(fn, /console\.(log|error)\([^)]*(apiKey|FIRECRAWL_API_KEY)/, "the key must never be logged");
  const sql = readFileSync(`${root}supabase/migrations/20261216120000_prospect_finder_live_search.sql`, "utf8");
  assert.match(sql, /create or replace function public\.pf_live_run_claim/);
  assert.match(sql, /pg_advisory_xact_lock/);
  assert.match(sql, /credits_used/);
  assert.match(sql, /check \(mode in \('sample', 'live'\)\)/);
  assert.doesNotMatch(sql, /grant execute on function public\.pf_live_run_\w+\([^)]*\) to (anon|authenticated)/);
});
