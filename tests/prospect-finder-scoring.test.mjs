// Prospect Finder scoring with OpenRouter's Decisions endpoint (Gemini Decision 1), tested with
// MOCKED responses only. Any real network call fails the test: global fetch is replaced below.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { runPipeline } from "../supabase/functions/_shared/prospect-finder/pipeline.ts";
import { SampleSearchProvider } from "../supabase/functions/_shared/prospect-finder/provider.ts";
import { DEFAULTS, DEFAULT_SCORING_MODEL, readSettings } from "../supabase/functions/_shared/prospect-finder/settings.ts";
import { briefToQuestions, QUESTION_KEYS } from "../supabase/functions/_shared/prospect-finder/questions.ts";
import { DECISIONS_URL, OpenRouterDecisionsScorer, ScoringError } from "../supabase/functions/_shared/prospect-finder/openrouter-scorer.ts";
import { PERSONAL_KINDS, isLinkedIn } from "../supabase/functions/_shared/prospect-finder/guardrails.ts";
import { SAMPLE_BRIEF } from "../supabase/functions/_shared/prospect-finder/sample-data.ts";

globalThis.fetch = () => { throw new Error("A real network call was attempted in a test"); };

const root = fileURLToPath(new URL("../", import.meta.url));
const FAKE_KEY = "test-key-not-real";
const brief = { ...SAMPLE_BRIEF, region: "greater-manchester" };
const openrouterSettings = { ...DEFAULTS, scorer: "openrouter" };

// A mock OpenRouter: records every request and answers from `answersFor(businessName)`.
function mockSend(answersFor, status = 200) {
  const calls = [];
  const send = async (url, init) => {
    calls.push({ url, init, body: JSON.parse(init.body) });
    return { ok: status >= 200 && status < 300, status, json: async () => (status === 200 ? { id: "gen-dec-mock", model: "mock", answers: answersFor(JSON.parse(init.body).state.name), usage: { input_tokens: 1, output_tokens: 1 } } : { error: { code: status, message: "mock error" } }) };
  };
  return { send, calls };
}
const good = { is_business: { type: "noul", noul: 0.97 }, in_area: { type: "noul", noul: 0.9 }, fits_brief: { type: "score", score: 3.6 }, has_published_contact: { type: "noul", noul: 0.95 } };
const scorerWith = (send, model = DEFAULT_SCORING_MODEL) => new OpenRouterDecisionsScorer({ apiKey: FAKE_KEY, model, send });

test("scoring defaults to the sample scorer; the model is one setting, Gemini Decision 1 by default, Decision 2 switchable", () => {
  const s = readSettings({});
  assert.equal(s.scorer, "sample");
  assert.equal(s.enabled, false, "the feature switch stays off by default");
  assert.equal(s.scoringModel, "google/gemini-decision-1");
  assert.equal(readSettings({ PROSPECT_FINDER_MODEL: "google/gemini-decision-2" }).scoringModel, "google/gemini-decision-2");
  assert.equal(readSettings({ PROSPECT_FINDER_MODEL: "some/other-model" }).scoringModel, "google/gemini-decision-1", "unknown models fall back to the default");
  assert.equal(readSettings({ PROSPECT_FINDER_SCORER: "openrouter" }).scorer, "openrouter");
  assert.equal(readSettings({ PROSPECT_FINDER_SCORER: "yes" }).scorer, "sample");
});

test("the model id is written in settings.ts and nowhere else in the code", () => {
  const tracked = execFileSync("git", ["ls-files", "app", "lib", "supabase", "next.config.ts"], { cwd: root, encoding: "utf8" }).split("\n").filter(Boolean);
  const hits = tracked.filter((f) => existsSync(join(root, f)) && /gemini-decision/.test(readFileSync(join(root, f), "utf8")));
  assert.deepEqual(hits, ["supabase/functions/_shared/prospect-finder/settings.ts"]);
});

test("the brief becomes a short list of typed yes/no (noul) and score questions", () => {
  const q = briefToQuestions(brief);
  assert.deepEqual(Object.keys(q), [...QUESTION_KEYS]);
  for (const key of Object.keys(q)) assert.match(key, /^[A-Za-z0-9_-]{1,64}$/, `${key} breaks the question-key rule`);
  assert.equal(q.is_business.type, "noul");
  assert.equal(q.in_area.type, "noul");
  assert.match(q.in_area.instructions, /Greater Manchester/);
  assert.equal(q.fits_brief.type, "score");
  assert.ok(q.fits_brief.criteria.length >= 3, "score needs ordered levels, lowest first");
  assert.match(q.fits_brief.instructions, /letting agents and property managers/);
  assert.match(briefToQuestions({ ...brief, region: "uk" }).in_area.instructions, /United Kingdom/);
});

test("request: POST /api/v1/decisions with the key as a Bearer header, the chosen model, and only sourced, non-personal facts", async () => {
  const { send, calls } = mockSend(() => good);
  await runPipeline(brief, { provider: new SampleSearchProvider(), scorer: scorerWith(send, "google/gemini-decision-2"), settings: openrouterSettings });
  assert.ok(calls.length > 0);
  for (const { url, init, body } of calls) {
    assert.equal(url, "https://openrouter.ai/api/v1/decisions");
    assert.equal(url, DECISIONS_URL);
    assert.equal(init.method, "POST");
    assert.equal(init.headers.Authorization, `Bearer ${FAKE_KEY}`);
    assert.equal(body.model, "google/gemini-decision-2");
    assert.deepEqual(Object.keys(body.questions), [...QUESTION_KEYS]);
    for (const fact of body.state.facts) {
      assert.match(fact.source, /^https:\/\//, "a fact without a source link was sent");
      assert.ok(!isLinkedIn(fact.source), "LinkedIn data was sent");
    }
    assert.doesNotMatch(JSON.stringify(body), /gmail\.com|Sample Street|J\. Sample|A private landlord|07700 900456/, "a personal detail was sent to the model");
    assert.ok(!body.state.facts.some((f) => PERSONAL_KINDS.includes(f.detail)));
  }
  const names = calls.map((c) => c.body.state.name);
  assert.ok(!names.includes("Mersey Lettings & Sales"), "a LinkedIn-only business reached the model");
});

test("answers become scores with a reason and source link for every point", async () => {
  const { send } = mockSend(() => good);
  const result = await runPipeline(brief, { provider: new SampleSearchProvider(), scorer: scorerWith(send), settings: openrouterSettings });
  assert.ok(result.suggestions.length > 0);
  for (const b of [...result.suggestions, ...result.belowThreshold]) {
    assert.equal(b.score, Math.min(100, b.reasons.reduce((s, r) => s + r.points, 0)));
    for (const r of b.reasons) assert.match(r.sourceUrl ?? "", /^https:\/\//, `${b.name}: a reason has no source link`);
    for (const f of b.facts) assert.match(f.sourceUrl, /^https:\/\//);
  }
});

test("the model's no, a refusal or a missing answer drops the business; it is never suggested on a guess", async () => {
  const answers = {
    "Northgate Lettings Ltd": { ...good, is_business: { type: "noul", noul: 0.1 } },
    "Irwell Property Management Ltd": { ...good, in_area: { type: "noul", noul: 0.2 } },
    "Pennine Block Management Ltd": { ...good, is_business: { type: "refusal" } },
    "Hartley Homes Lettings": { is_business: good.is_business, in_area: good.in_area },
  };
  const { send } = mockSend((name) => answers[name] ?? good);
  const result = await runPipeline(brief, { provider: new SampleSearchProvider(), scorer: scorerWith(send), settings: openrouterSettings });
  const kept = [...result.suggestions, ...result.belowThreshold].map((b) => b.name);
  for (const name of Object.keys(answers)) assert.ok(!kept.includes(name), `${name} should have been dropped`);
  const reasons = Object.fromEntries(result.dropped.map((d) => [d.what, d.reason]));
  assert.match(reasons["Northgate Lettings Ltd"], /businesses only/);
  assert.match(reasons["Irwell Property Management Ltd"], /outside the chosen region/);
  assert.match(reasons["Pennine Block Management Ltd"], /did not confirm/);
  assert.match(reasons["Hartley Homes Lettings"], /did not score/);
  // The guardrails before scoring still apply.
  assert.ok(result.dropped.some((d) => d.reason === "LinkedIn data is not used"));
  assert.ok(result.dropped.some((d) => /businesses only: people/.test(d.reason)));
});

test("an OpenRouter error stops the run without exposing the key", async () => {
  const { send } = mockSend(() => good, 402);
  await assert.rejects(
    runPipeline(brief, { provider: new SampleSearchProvider(), scorer: scorerWith(send), settings: openrouterSettings }),
    (error) => error instanceof ScoringError && error.status === 402 && !error.message.includes(FAKE_KEY),
  );
  assert.throws(() => new OpenRouterDecisionsScorer({ apiKey: "", model: DEFAULT_SCORING_MODEL, send }), ScoringError);
});

test("nothing calls OpenRouter unless the settings choose it", async () => {
  const { send, calls } = mockSend(() => good);
  await assert.rejects(runPipeline(brief, { provider: new SampleSearchProvider(), scorer: scorerWith(send), settings: DEFAULTS }), /Only sample mode/);
  assert.equal(calls.length, 0, "OpenRouter was called while the scorer setting was sample");
});

test("the OpenRouter key is server-side only: read from a secret in the edge function, never in the repo or browser code", () => {
  const tracked = execFileSync("git", ["ls-files"], { cwd: root, encoding: "utf8" }).split("\n").filter((f) => f && !/\.(png|jpe?g|webp|mp4|ico|woff2?|pdf)$/i.test(f) && existsSync(join(root, f)));
  const users = [];
  for (const f of tracked.filter((f) => f !== "tests/prospect-finder-scoring.test.mjs")) { // this file names the patterns
    const text = readFileSync(join(root, f), "utf8");
    assert.doesNotMatch(text, /sk-or-v1-[A-Za-z0-9]{10,}/, `${f} contains an OpenRouter key`);
    assert.doesNotMatch(text, /NEXT_PUBLIC_OPENROUTER/, `${f} would put an OpenRouter value in browser code`);
    // The separate demo apps (demo-apps-backend/) have their own key and are not part of Prospect Finder.
    if (f.startsWith("supabase/") && /Deno\.env\.get\("OPENROUTER_API_KEY"\)/.test(text)) users.push(f);
  }
  assert.deepEqual(users, ["supabase/functions/prospect-finder-run/index.ts"], "only the Prospect Finder run function may read the key");
  for (const f of tracked.filter((f) => f.startsWith("app/") || f.startsWith("lib/"))) {
    assert.doesNotMatch(readFileSync(join(root, f), "utf8"), /openrouter-scorer|OPENROUTER_API_KEY/, `${f}: browser code must not use the OpenRouter scorer`);
  }
  const fn = readFileSync(join(root, "supabase/functions/prospect-finder-run/index.ts"), "utf8");
  for (const line of fn.split("\n").filter((l) => /console\./.test(l))) assert.doesNotMatch(line, /openRouterKey|apiKey|OPENROUTER|headers|body/i, `a log line could expose the key: ${line.trim()}`);
  // The built site carries no OpenRouter code.
  const chunks = join(root, "out", "_next", "static", "chunks");
  if (existsSync(chunks)) {
    for (const f of readdirSync(chunks, { recursive: true }).filter((f) => String(f).endsWith(".js"))) {
      assert.doesNotMatch(readFileSync(join(chunks, String(f)), "utf8"), /openrouter\.ai|gemini-decision/, `browser chunk ${f} contains OpenRouter code`);
    }
  }
});
