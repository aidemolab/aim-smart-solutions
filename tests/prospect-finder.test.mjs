// Prospect Finder (Stage 3): the pipeline and its guardrails, run on the fictional sample data.
// Imports the shared TypeScript directly (Node strips the types).
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { runPipeline, BriefError } from "../supabase/functions/_shared/prospect-finder/pipeline.ts";
import { SampleSearchProvider } from "../supabase/functions/_shared/prospect-finder/provider.ts";
import { SampleRulesScorer } from "../supabase/functions/_shared/prospect-finder/scoring.ts";
import { DEFAULTS, NEVER, readSettings } from "../supabase/functions/_shared/prospect-finder/settings.ts";
import { canRunToday, checkBrief, isLinkedIn } from "../supabase/functions/_shared/prospect-finder/guardrails.ts";
import { SAMPLE_BRIEF } from "../supabase/functions/_shared/prospect-finder/sample-data.ts";

const root = fileURLToPath(new URL("../", import.meta.url));
const deps = { provider: new SampleSearchProvider(), scorer: new SampleRulesScorer(), settings: DEFAULTS };
const run = (region = "greater-manchester", extra = {}) => runPipeline({ ...SAMPLE_BRIEF, region, ...extra }, deps);
const all = (result) => [...result.suggestions, ...result.belowThreshold];

test("the feature switch is off unless set to exactly \"on\", and the region is not decided", () => {
  assert.equal(readSettings({}).enabled, false);
  assert.equal(readSettings({ PROSPECT_FINDER: "true" }).enabled, false);
  assert.equal(readSettings({ PROSPECT_FINDER: "on" }).enabled, true);
  assert.equal(readSettings({}).region, null, "the demo region must stay a setting until Alaa decides");
  assert.equal(readSettings({ PROSPECT_FINDER_REGION: "uk" }).region, "uk");
  assert.equal(readSettings({ PROSPECT_FINDER_REGION: "london" }).region, null);
  assert.deepEqual(NEVER, { sendsMessages: false, aiCalling: false, usesLinkedIn: false });
});

test("every fact shown has an https source link", async () => {
  for (const region of ["greater-manchester", "uk"]) {
    const result = await run(region);
    assert.ok(result.suggestions.length > 0, `no suggestions for ${region}`);
    for (const business of all(result)) {
      for (const fact of business.facts) assert.match(fact.sourceUrl, /^https:\/\//, `${business.name}: ${fact.label} has no source link`);
      for (const reason of business.reasons) if (reason.sourceUrl) assert.match(reason.sourceUrl, /^https:\/\//);
    }
    assert.ok(result.dropped.some((d) => d.reason === "no source link"), "the unsourced sample fact was not dropped");
  }
});

test("businesses only; nothing personal; no LinkedIn; published contacts only; sole traders flagged", async () => {
  const result = await run();
  const names = all(result).map((b) => b.name);
  assert.ok(result.dropped.some((d) => /businesses only/.test(d.reason)), "the private individual was not dropped");
  assert.ok(!names.some((n) => /landlord/i.test(n)), "a person was suggested");
  assert.ok(result.dropped.some((d) => d.reason === "LinkedIn data is not used"), "the LinkedIn page was not dropped");
  assert.ok(!names.includes("Mersey Lettings & Sales"), "a business known only from LinkedIn was suggested");
  for (const business of all(result)) {
    for (const fact of business.facts) {
      assert.ok(!isLinkedIn(fact.sourceUrl), `${business.name}: LinkedIn source`);
      assert.doesNotMatch(fact.kind, /personal|home-address|director|date-of-birth/, `${business.name}: personal fact ${fact.kind}`);
      assert.doesNotMatch(fact.value, /@gmail\.com/, `${business.name}: a webmail address got through`);
    }
  }
  assert.ok(result.dropped.some((d) => d.reason === "contact detail not published by the business"), "the unpublished contact was not dropped");
  // The sole-trader label follows the type chosen: never on by default ("any").
  assert.ok(!all(result).some((b) => b.soleTrader), "the sole-trader label must not switch on by default");
  const solo = await run("greater-manchester", { businessType: "solo" });
  assert.ok(all(solo).some((b) => b.name === "Hartley Homes Lettings"), "the solo trader is kept when solo traders are chosen");
  assert.ok(all(solo).every((b) => b.soleTrader && b.register === "not-found"), "solo runs keep only businesses not on Companies House, labelled");
  const small = await run("greater-manchester", { businessType: "small" });
  assert.ok(all(small).length > 0 && all(small).every((b) => b.register === "registered" && !b.soleTrader), "small runs keep only registered companies");
});

test("the region is respected", async () => {
  const gm = all(await run("greater-manchester")).map((b) => b.town);
  assert.ok(!gm.includes("London") && !gm.includes("Leeds"), "Greater Manchester run returned businesses elsewhere");
  const uk = all(await run("uk")).map((b) => b.town);
  assert.ok(uk.includes("London") && uk.includes("Bolton"), "UK-wide run should include both");
});

test("scoring is separate from the provider, explained point by point, and suggestions respect the limits", async () => {
  const result = await run("uk", { maxResults: 3 });
  assert.ok(result.suggestions.length <= 3);
  for (const s of result.suggestions) {
    assert.ok(s.score >= DEFAULTS.minScore);
    assert.equal(s.score, Math.min(100, s.reasons.reduce((sum, r) => sum + r.points, 0)), `${s.name}: score does not add up`);
  }
  assert.ok(result.belowThreshold.some((b) => b.name === "Croal Valley Care Ltd"), "the off-sector business should fall below the threshold");
  assert.deepEqual(result.stages.map((s) => s.stage), ["Search", "Read", "Score", "Suggest"]);
});

test("briefs aimed at people or LinkedIn are refused, and only sample mode runs", async () => {
  assert.ok(checkBrief({ ...SAMPLE_BRIEF, region: "uk", sector: "homeowners in Bolton" }).length > 0);
  assert.ok(checkBrief({ ...SAMPLE_BRIEF, region: "uk", idealCustomer: "people on LinkedIn" }).length > 0);
  await assert.rejects(runPipeline({ ...SAMPLE_BRIEF, region: "uk", sector: "tenants" }, deps), BriefError);
  await assert.rejects(runPipeline({ ...SAMPLE_BRIEF, region: "uk" }, { ...deps, provider: { id: "x", live: true, search: async () => [] } }), /Only sample mode/);
});

test("one run per visitor per day", () => {
  const now = new Date("2026-12-15T12:00:00Z");
  assert.equal(canRunToday(null, now), true);
  assert.equal(canRunToday("2026-12-15T08:00:00Z", now), false);
  assert.equal(canRunToday("2026-12-14T23:00:00Z", now), true);
  const sql = readFileSync(join(root, "supabase/migrations/20261215120000_prospect_finder.sql"), "utf8");
  assert.match(sql, /create or replace function public\.pf_run_claim/);
  assert.match(sql, /interval '24 hours'/);
});

const files = (dir) => readdirSync(dir).flatMap((n) => statSync(join(dir, n)).isDirectory() ? files(join(dir, n)) : [join(dir, n)]);
const pfCode = () => [
  ...files(join(root, "supabase/functions/_shared/prospect-finder")),
  join(root, "supabase/functions/_shared/pf-http.ts"),
  ...files(join(root, "supabase/functions/prospect-finder-run")),
  ...files(join(root, "supabase/functions/prospect-finder-review")),
  ...files(join(root, "app/prospect-finder")),
].map((f) => [f, readFileSync(f, "utf8")]);

test("no live Firecrawl or model calls, no sending, no AI calling, no secrets in the code", () => {
  for (const [file, code] of pfCode()) {
    assert.doesNotMatch(code, /openai\.com|anthropic\.com|generativelanguage/i, `${file} calls a live provider or model`);
    // Firecrawl (Alaa's choice for gathering data) is called only from provider.ts, and its key is
    // named only where it is read (the run function) or checked for presence (settings.ts).
    if (!/prospect-finder[\\/]provider\.ts$/.test(file)) assert.doesNotMatch(code, /api\.firecrawl\.dev/i, `${file} calls Firecrawl outside the provider`);
    if (!/(prospect-finder-run[\\/]index|prospect-finder[\\/]settings)\.ts$/.test(file)) assert.doesNotMatch(code, /FIRECRAWL_API_KEY/, `${file} names the Firecrawl key`);
    // OpenRouter (Alaa's choice, 16 Dec) is allowed only in its own scorer file.
    if (!/openrouter-scorer\.ts$/.test(file)) assert.doesNotMatch(code, /openrouter\.ai/i, `${file} calls OpenRouter outside the scorer`);
    assert.doesNotMatch(code, /\bvapi\b|twilio|\bresend\b|smtp|sendgrid|mailgun|nodemailer|sendMail|\bsms\b/i, `${file} could send a message or make a call`);
    assert.doesNotMatch(code, /sk_live|sk-[A-Za-z0-9]{20}|service_role_key\s*=|eyJhbGciOi/, `${file} contains a secret`);
    if (/[\\/]_shared[\\/]prospect-finder[\\/]/.test(file)) assert.doesNotMatch(code, /fetch\(/, `${file}: the shared core must make no network calls`);
    // The edge functions may only reach Cloudflare Turnstile and this Supabase project.
    for (const m of code.matchAll(/fetch\(([^,)]+)/g)) {
      assert.match(m[1], /challenges\.cloudflare\.com\/turnstile|\$\{supabaseUrl\}/, `${file} fetches something other than Turnstile or Supabase: ${m[1]}`);
    }
  }
});

test("the hidden page is noindex, nofollow and only built when the switch is on", () => {
  const pageSrc = readFileSync(join(root, "app/prospect-finder/page.pf.tsx"), "utf8");
  assert.match(pageSrc, /robots: \{ index: false, follow: false/, "the page must be noindex, nofollow");
  const config = readFileSync(join(root, "next.config.ts"), "utf8");
  assert.match(config, /NEXT_PUBLIC_PROSPECT_FINDER === "on"/);
  assert.match(config, /prospectFinderOn \? \["pf\.tsx"\] : \[\]/, "the .pf.tsx page must only be built with the switch on");
  assert.ok(!readdirSync(join(root, "app/prospect-finder")).includes("page.tsx"), "a plain page.tsx would always be built");
});

test("migrations: row-level security on every Prospect Finder table, sources required, no LinkedIn", () => {
  const sql = readFileSync(join(root, "supabase/migrations/20261215120000_prospect_finder.sql"), "utf8");
  const tables = [...sql.matchAll(/create table if not exists public\.(pf_\w+)/g)].map((m) => m[1]);
  assert.ok(tables.length >= 5, "expected the Prospect Finder tables");
  for (const t of tables) {
    assert.match(sql, new RegExp(`alter table public\\.${t} enable row level security`), `${t} has no row-level security`);
    assert.match(sql, new RegExp(`revoke all on public\\.${t} from anon, authenticated`), `${t} is open to anon or authenticated`);
  }
  assert.match(sql, /source_url\s+text\s+not null check \(source_url ~ '\^https:\/\/'\)/, "facts must require an https source link");
  assert.match(sql, /linkedin/i, "facts must refuse LinkedIn sources");
  assert.doesNotMatch(sql, /create policy/i, "no policies yet: only the edge functions (service role) may touch the tables");
});
