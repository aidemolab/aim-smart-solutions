// Prospect Finder live search through Firecrawl Alexandria (Maps, Companies House, then the
// business's own website), tested with MOCKED responses only. Any real network call fails the
// test: global fetch is replaced below. Nothing is spent.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { runPipeline } from "../supabase/functions/_shared/prospect-finder/pipeline.ts";
import { AlexandriaProvider, COMPANIES_HOUSE, FIRECRAWL_SCRAPE_URL, LiveLimitError, MAPS, SampleSearchProvider, SearchError } from "../supabase/functions/_shared/prospect-finder/provider.ts";
import { DEFAULTS, readSettings } from "../supabase/functions/_shared/prospect-finder/settings.ts";
import { SampleRulesScorer } from "../supabase/functions/_shared/prospect-finder/scoring.ts";
import { OpenRouterDecisionsScorer } from "../supabase/functions/_shared/prospect-finder/openrouter-scorer.ts";
import { SAMPLE_BRIEF } from "../supabase/functions/_shared/prospect-finder/sample-data.ts";

globalThis.fetch = () => { throw new Error("A real network call was attempted in a test"); };

const root = fileURLToPath(new URL("../", import.meta.url));
const FAKE_KEY = "fc-test-key-not-real";
const brief = { ...SAMPLE_BRIEF, sector: "plumbers", region: "greater-manchester", town: "Bolton", businessType: "any" };
const liveSettings = { ...DEFAULTS, mode: "live", scorer: "openrouter" };
const LIMITS = { mapsPages: 3, companiesHouseChecks: 10, siteReads: 10 };

const place = (id, name, extra = {}) => ({
  feature_id: id, name, categories: ["Plumber"], address: `1 High St, Bolton BL1 1AA, United Kingdom`,
  address_lines: ["1 High St", "Bolton BL1 1AA"], phone: "01204 000000", website: `https://${id}.example.co.uk/`,
  rating: 4.7, review_count: 31, maps_url: `https://maps.firecrawl.dev/place/${id}`, business_status: "operational", ...extra,
});
const company = (name, extra = {}) => ({
  name, status: "Active", company_number: "01234567", company_type: "Private limited company",
  address: "2 King St, Bolton BL1 2AA", url: "https://find-and-update.company-information.service.gov.uk/company/01234567", ...extra,
});

// A mock Firecrawl: Maps pages by cursor, Companies House records by name, website pages by URL.
function mockFirecrawl({ pages = [], companies = {}, sites = {}, chError = false } = {}) {
  const calls = [];
  const send = async (url, init) => {
    const body = JSON.parse(init.body);
    calls.push({ url, init, body });
    const ok = (data) => ({ ok: true, status: 200, json: async () => data });
    if (body.alexandria?.provider === MAPS.provider) {
      const index = body.alexandria.options.cursor ? Number(body.alexandria.options.cursor) / 20 : 0;
      const page = pages[index] ?? { results: [], has_more: false };
      return ok({ success: true, data: { alexandria: [{ ...MAPS, creditsCost: 10, data: { ...page, next_cursor: page.has_more ? String((index + 1) * 20) : null }, records: page.results }], creditsCost: 10 } });
    }
    if (body.alexandria?.provider === COMPANIES_HOUSE.provider) {
      if (chError) return ok({ success: true, data: { alexandria: [{ error: { code: "upstream_error" }, creditsCost: 0 }], creditsCost: 0 } });
      const records = companies[body.alexandria.options.name_includes] ?? [];
      return ok({ success: true, data: { alexandria: [{ ...COMPANIES_HOUSE, creditsCost: 5, data: { records }, records }], creditsCost: 5 } });
    }
    if (body.url) {
      const markdown = sites[body.url] ?? `# Welcome\n\nFamily plumbers serving Bolton. Email info@${new URL(body.url).hostname} or jane.smith@${new URL(body.url).hostname}.`;
      return ok({ success: true, data: { markdown, metadata: { url: body.url, statusCode: 200, creditsUsed: 1 } } });
    }
    return { ok: false, status: 400, json: async () => ({ success: false }) };
  };
  const of = (kind) => calls.filter((c) => (kind === "maps" ? c.body.alexandria?.provider === MAPS.provider : kind === "ch" ? c.body.alexandria?.provider === COMPANIES_HOUSE.provider : Boolean(c.body.url)));
  return { send, calls, of };
}
const claimOk = async () => "ok";
const providerWith = (send, { limits = LIMITS, claimLiveRun = claimOk } = {}) => new AlexandriaProvider({ apiKey: FAKE_KEY, limits, send, claimLiveRun });

// A mock OpenRouter that says yes to everything, so the live pipeline can run end to end.
const yesScorer = () => new OpenRouterDecisionsScorer({
  apiKey: "or-test-key-not-real", model: DEFAULTS.scoringModel,
  send: async () => ({ ok: true, status: 200, json: async () => ({ answers: { is_business: { type: "noul", noul: 0.95 }, in_area: { type: "noul", noul: 0.9 }, fits_brief: { type: "score", score: 3.5 }, has_published_contact: { type: "noul", noul: 0.9 } } }) }),
});
const live = (send, b = brief, limits = LIMITS) => runPipeline({ ...b, maxResults: 10 }, { provider: providerWith(send, { limits }), scorer: yesScorer(), settings: { ...liveSettings, maxSuggestions: 10, minScore: 0 } });
const everyone = (run) => [...run.suggestions, ...run.belowThreshold];

test("request: POST /v2/scrape with an alexandria body for Maps, the key as a Bearer header", async () => {
  const { send, calls } = mockFirecrawl({ pages: [{ results: [place("a", "Alpha Plumbing")], has_more: false }] });
  await providerWith(send).search(brief);
  const first = calls[0];
  assert.equal(first.url, FIRECRAWL_SCRAPE_URL);
  assert.equal(first.init.method, "POST");
  assert.equal(first.init.headers.Authorization, `Bearer ${FAKE_KEY}`);
  assert.deepEqual({ provider: first.body.alexandria.provider, capability: first.body.alexandria.capability }, { provider: "firecrawl-maps", capability: "businesses/search" });
  const o = first.body.alexandria.options;
  assert.equal(o.query, "plumbers in Bolton");
  assert.equal(o.country, "gb");
  assert.equal(o.locality, "Bolton");
  assert.equal(o.include_opening_hours, false);
  assert.ok(!("cursor" in o), "the first page sends no cursor");
});

test("paging: next_cursor is followed with the same query until has_more is false, and places are de-duplicated by feature_id", async () => {
  const { send, of } = mockFirecrawl({ pages: [
    { results: [place("a", "Alpha Plumbing"), place("b", "Bravo Heating")], has_more: true },
    { results: [place("b", "Bravo Heating"), place("c", "Charlie Pipes")], has_more: false },
    { results: [place("d", "Never Asked For")], has_more: false },
  ] });
  const provider = providerWith(send);
  const pages = await provider.search(brief);
  const maps = of("maps");
  assert.equal(maps.length, 2, "stops when has_more is false");
  assert.equal(maps[1].body.alexandria.options.cursor, "20");
  assert.equal(maps[1].body.alexandria.options.query, maps[0].body.alexandria.options.query);
  assert.equal(provider.lastRun.places, 3, "Bravo appears twice but is kept once");
  const names = pages.filter((p) => p.sourceName === "Maps listing").map((p) => p.facts[0].value);
  assert.deepEqual(names, ["Alpha Plumbing", "Bravo Heating", "Charlie Pipes"]);
});

test("closed businesses are dropped: only operational places are kept", async () => {
  const { send } = mockFirecrawl({ pages: [{ results: [
    place("a", "Open Plumbing"),
    place("b", "Shut For Good", { business_status: "permanently_closed" }),
    place("c", "Shut For Now", { business_status: "temporarily_closed" }),
    place("d", "No Status", { business_status: null }),
  ], has_more: false }] });
  const provider = providerWith(send);
  const pages = await provider.search(brief);
  assert.equal(provider.lastRun.places, 1);
  assert.deepEqual([...new Set(pages.map((p) => p.businessKey))], ["maps:a"]);
});

test("Companies House: a match is a registered company with a sourced status; no match is labelled \"Not on Companies House\", never a fact", async () => {
  const { send, of } = mockFirecrawl({
    pages: [{ results: [place("a", "Alpha Plumbing Ltd"), place("b", "Bob the Plumber")], has_more: false }],
    companies: { "alpha plumbing": [company("ALPHA PLUMBING LIMITED", { accounts: { category: "micro-entity" } })] },
  });
  const run = await live(send);
  const ch = of("ch");
  assert.equal(ch.length, 2);
  assert.deepEqual(ch[0].body.alexandria.options, { name_includes: "alpha plumbing", statuses: ["active"], registered_office_contains: "Bolton" });
  const alpha = everyone(run).find((b) => b.name === "Alpha Plumbing Ltd");
  const bob = everyone(run).find((b) => b.name === "Bob the Plumber");
  assert.equal(alpha.register, "registered");
  assert.equal(alpha.size, "micro");
  const status = alpha.facts.find((f) => f.kind === "company-status");
  assert.match(status.sourceUrl, /^https:\/\/find-and-update\.company-information\.service\.gov\.uk\//);
  assert.equal(bob.register, "not-found");
  assert.equal(bob.size, null);
  assert.ok(!bob.facts.some((f) => /companies house|sole trader/i.test(`${f.label} ${f.value}`)), "\"Not on Companies House\" must not become a fact");
  assert.ok(!bob.facts.some((f) => f.kind === "business-address"), "no street address for a business not on Companies House (it may be a home)");
  assert.ok(!alpha.soleTrader && !bob.soleTrader, "the sole-trader label is off when the type is \"Any\"");
});

test("Companies House: an unknown size is \"not-known\", and a failed check is \"not-checked\"", async () => {
  const one = mockFirecrawl({ pages: [{ results: [place("a", "Alpha Plumbing")], has_more: false }], companies: { "alpha plumbing": [company("ALPHA PLUMBING LTD")] } });
  assert.equal(everyone(await live(one.send))[0].size, "not-known");
  const failed = mockFirecrawl({ pages: [{ results: [place("a", "Alpha Plumbing")], has_more: false }], chError: true });
  assert.equal(everyone(await live(failed.send))[0].register, "not-checked");
});

test("each business-type choice keeps the right results", async () => {
  const setup = () => mockFirecrawl({
    pages: [{ results: [place("m", "Micro Pipes"), place("s", "Small Boilers"), place("u", "Unknown Size Ltd"), place("t", "Tom Plumbs")], has_more: false }],
    companies: {
      "micro pipes": [company("MICRO PIPES LTD", { accounts: { category: "micro-entity" } })],
      "small boilers": [company("SMALL BOILERS LIMITED", { accounts: { category: "small" } })],
      "unknown size": [company("UNKNOWN SIZE LTD")],
    },
  });
  const names = async (businessType) => everyone(await live(setup().send, { ...brief, businessType })).map((b) => b.name).sort();
  assert.deepEqual(await names("any"), ["Micro Pipes", "Small Boilers", "Tom Plumbs", "Unknown Size Ltd"]);
  assert.deepEqual(await names("solo"), ["Tom Plumbs"]);
  assert.deepEqual(await names("micro"), ["Micro Pipes", "Unknown Size Ltd"]);
  assert.deepEqual(await names("small"), ["Small Boilers", "Unknown Size Ltd"]);
  const solo = everyone(await live(setup().send, { ...brief, businessType: "solo" }));
  assert.ok(solo.every((b) => b.soleTrader), "solo runs carry the sole-trader label");
  const micro = everyone(await live(setup().send, { ...brief, businessType: "micro" }));
  assert.equal(micro.find((b) => b.name === "Unknown Size Ltd").size, "not-known", "an unknown size is kept and labelled");
  assert.ok(micro.every((b) => !b.soleTrader));
});

test("every limit is respected: Maps pages, Companies House checks and website reads", async () => {
  const many = Array.from({ length: 20 }, (_, i) => place(`p${i}`, `Plumber Number ${i}`));
  const pagesOf = () => [{ results: many.slice(0, 10), has_more: true }, { results: many.slice(10), has_more: true }, { results: [], has_more: true }];
  const a = mockFirecrawl({ pages: pagesOf() });
  await providerWith(a.send, { limits: { mapsPages: 1, companiesHouseChecks: 3, siteReads: 2 } }).search(brief);
  assert.equal(a.of("maps").length, 1, "Maps pages");
  assert.equal(a.of("ch").length, 3, "Companies House checks");
  assert.equal(a.of("site").length, 2, "website reads");
  const b = mockFirecrawl({ pages: pagesOf() });
  await providerWith(b.send, { limits: { mapsPages: 2, companiesHouseChecks: 0, siteReads: 0 } }).search(brief);
  assert.equal(b.of("maps").length, 2);
  assert.equal(b.of("ch").length + b.of("site").length, 0);
  // Defaults: 3 Maps pages, 10 Companies House checks, 10 website reads.
  assert.deepEqual({ m: DEFAULTS.mapsPages, c: DEFAULTS.companiesHouseChecks, s: DEFAULTS.siteReads, d: DEFAULTS.dailyLiveRuns }, { m: 3, c: 10, s: 10, d: 3 });
  const set = readSettings({ PROSPECT_FINDER_MAPS_PAGES: "2", PROSPECT_FINDER_CH_CHECKS: "4", PROSPECT_FINDER_SITE_READS: "5", PROSPECT_FINDER_DAILY_RUNS: "ten" });
  assert.deepEqual({ m: set.mapsPages, c: set.companiesHouseChecks, s: set.siteReads, d: set.dailyLiveRuns }, { m: 2, c: 4, s: 5, d: 3 });
});

test("the daily limit stops the run with a plain message and no Firecrawl call", async () => {
  const { send, calls } = mockFirecrawl({ pages: [{ results: [place("a", "Alpha")], has_more: false }] });
  await assert.rejects(providerWith(send, { claimLiveRun: async () => "limit" }).search(brief), (e) => e instanceof LiveLimitError && /today's limit/.test(e.message));
  await assert.rejects(providerWith(send, { claimLiveRun: async () => "unavailable" }).search(brief), SearchError);
  assert.equal(calls.length, 0);
});

test("no LinkedIn and no social profiles: they are never read, and only role mailboxes at the business's own domain are kept", async () => {
  const { send, of } = mockFirecrawl({ pages: [{ results: [
    place("a", "Alpha Plumbing"),
    place("l", "Linked Only", { website: "https://www.linkedin.com/company/linked-only" }),
    place("f", "Face Only", { website: "https://www.facebook.com/faceonly" }),
  ], has_more: false }] });
  const run = await live(send);
  const read = of("site").map((c) => c.body.url);
  assert.deepEqual(read, ["https://a.example.co.uk/"]);
  for (const b of everyone(run)) {
    for (const f of b.facts) {
      assert.doesNotMatch(`${f.value} ${f.sourceUrl}`, /linkedin|lnkd\.in|facebook/i, `${b.name}: ${f.label}`);
      assert.match(f.sourceUrl, /^https:\/\//, `${b.name}: ${f.label} has no source link`);
    }
  }
  const alpha = everyone(run).find((b) => b.name === "Alpha Plumbing");
  assert.deepEqual(alpha.facts.filter((f) => f.kind === "business-email").map((f) => f.value), ["info@a.example.co.uk"], "jane.smith@ is a person's address and is left out");
  const site = alpha.facts.find((f) => f.kind === "description");
  assert.equal(site.sourceUrl, "https://a.example.co.uk/", "website facts keep the website as their source");
  const phone = alpha.facts.find((f) => f.kind === "business-phone");
  assert.equal(phone.sourceUrl, "https://maps.firecrawl.dev/place/a", "Maps facts keep the Maps listing as their source");
});

test("credits are recorded by source", async () => {
  const { send } = mockFirecrawl({
    pages: [{ results: [place("a", "Alpha Plumbing"), place("b", "Bravo")], has_more: true }, { results: [], has_more: false }],
    companies: { "alpha plumbing": [company("ALPHA PLUMBING LTD")] },
  });
  const provider = providerWith(send);
  await provider.search(brief);
  assert.deepEqual(provider.lastRun.credits, { maps: 20, companiesHouse: 10, websites: 2 });
  assert.deepEqual(provider.lastRun.calls, { maps: 2, companiesHouse: 2, websites: 2 });
  assert.equal(provider.lastRun.creditsReported, true);
});

test("a failed Maps request reports the status only, never the key or the reply", async () => {
  const send = async () => ({ ok: false, status: 402, json: async () => ({ error: `bad key ${FAKE_KEY}` }) });
  await assert.rejects(providerWith(send).search(brief), (e) => e instanceof SearchError && e.status === 402 && !e.message.includes(FAKE_KEY));
});

test("the sample fallback still works with no network, and live search is refused unless the settings choose it", async () => {
  const sample = await runPipeline(brief, { provider: new SampleSearchProvider(), scorer: new SampleRulesScorer(), settings: readSettings({ PROSPECT_FINDER_SOURCE: "live" }) });
  assert.equal(sample.mode, "sample");
  assert.ok(sample.suggestions.length > 0);
  assert.equal(readSettings({ PROSPECT_FINDER_SOURCE: "live" }).mode, "sample", "no key, no live search");
  const { send, calls } = mockFirecrawl({ pages: [{ results: [place("a", "Alpha")], has_more: false }] });
  await assert.rejects(runPipeline(brief, { provider: providerWith(send), scorer: yesScorer(), settings: { ...DEFAULTS, scorer: "openrouter" } }), /Only sample mode/);
  await assert.rejects(runPipeline(brief, { provider: providerWith(send), scorer: new SampleRulesScorer(), settings: { ...DEFAULTS, mode: "live" } }), /Only sample mode/);
  assert.equal(calls.length, 0);
});

test("the run function uses Alexandria, reads the key server-side, and logs credits by source with no personal data", () => {
  const fn = readFileSync(`${root}supabase/functions/prospect-finder-run/index.ts`, "utf8");
  assert.match(fn, /new AlexandriaProvider\(/);
  assert.doesNotMatch(fn, /FirecrawlSearchProvider|v2\/search/, "the plain web search is gone from the live path");
  assert.match(fn, /Deno\.env\.get\("FIRECRAWL_API_KEY"\)/);
  assert.match(fn, /p_credits_by_source/);
  assert.doesNotMatch(fn, /console\.(log|error)\([^)]*(apiKey|FIRECRAWL_API_KEY)/, "the key must never be logged");
  const provider = readFileSync(`${root}supabase/functions/_shared/prospect-finder/provider.ts`, "utf8");
  assert.doesNotMatch(provider, /api\.firecrawl\.dev\/v2\/search/);
  const sql = readFileSync(`${root}supabase/migrations/20261216170000_prospect_finder_alexandria.sql`, "utf8");
  assert.match(sql, /credits_by_source jsonb/);
  assert.match(sql, /'unregistered'/);
  assert.doesNotMatch(sql, /grant execute on function public\.pf_live_run_\w+\([^)]*\) to (anon|authenticated)/);
});
