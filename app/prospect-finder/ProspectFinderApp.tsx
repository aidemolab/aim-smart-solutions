"use client";

// Prospect Finder screens: Brief, Results, Business card, Review, Pipeline, Report.
// Flow: Brief -> Search -> Read -> Score -> Suggest -> Review -> Follow up.
// "Run" sends the brief to the prospect-finder-run edge function (run-client.ts), which searches
// live sources server-side. If that function is off or not configured, the run uses fictional
// sample data in the browser and is labelled "Sample data". The owner reviews the suggestions and
// makes contact themselves: the app never sends a message or places a call.
import { useEffect, useMemo, useState } from "react";
import DemoBadge from "../components/DemoBadge";
import NewTabLink from "../components/NewTabLink";
import Turnstile from "../components/Turnstile";
import { runProspectFinder } from "./run-client";
import { BUSINESS_TYPES, PIPELINE_STAGES, REGIONS, type ProspectFinderSettings } from "../../supabase/functions/_shared/prospect-finder/settings.ts";
import { RUN_KEY, canRunToday } from "../../supabase/functions/_shared/prospect-finder/guardrails.ts";
import { SAMPLE_BRIEF } from "../../supabase/functions/_shared/prospect-finder/sample-data.ts";
import type { Brief, Business, BusinessType, PipelineStage, RegionId, ReviewDecision, RunResult, ScoredBusiness } from "../../supabase/functions/_shared/prospect-finder/types.ts";

type Screen = "brief" | "results" | "card" | "review" | "pipeline" | "report";
type Saved = {
  result: RunResult | null;
  decisions: Record<string, ReviewDecision>;
  notes: Record<string, string>;
  stages: Record<string, PipelineStage>;
};

const STATE_KEY = "aim-pf-state";
const EMPTY: Saved = { result: null, decisions: {}, notes: {}, stages: {} };
const SCREENS: { id: Screen; label: string }[] = [
  { id: "brief", label: "Brief" },
  { id: "results", label: "Results" },
  { id: "review", label: "Review" },
  { id: "pipeline", label: "Pipeline" },
  { id: "report", label: "Report" },
];
const FLOW = ["Brief", "Search", "Read", "Score", "Suggest", "Review", "Follow up"];

// Plain labels from the Companies House check. "Not on Companies House" is a label, not a fact.
function registerLabel(b: Pick<Business, "register" | "size">): string {
  if (b.register === "registered") return `Registered company · size: ${b.size === "micro" ? "micro" : b.size === "small" ? "small" : "Not known"}`;
  if (b.register === "not-found") return "Not on Companies House";
  return "Companies House not checked";
}

function load(): Saved {
  try { return { ...EMPTY, ...JSON.parse(localStorage.getItem(STATE_KEY) ?? "{}") }; } catch { return EMPTY; }
}

export default function ProspectFinderApp({ settings }: { settings: ProspectFinderSettings }) {
  const [saved, setSaved] = useState<Saved>(EMPTY);
  const [screen, setScreen] = useState<Screen>("brief");
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [ranToday, setRanToday] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const state = load();
    // Reading saved browser state once on load; it is not available during the static build.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSaved(state);
    setRanToday(!canRunToday(localStorage.getItem(RUN_KEY)));
    if (state.result) setScreen("results");
    setReady(true);
  }, []);

  // Always builds on the latest state, so quick clicks in a row are never lost.
  const update = (next: Partial<Saved> | ((current: Saved) => Partial<Saved>)) => {
    setSaved((current) => {
      const merged = { ...current, ...(typeof next === "function" ? next(current) : next) };
      localStorage.setItem(STATE_KEY, JSON.stringify(merged));
      return merged;
    });
  };

  const result = saved.result;
  const open = result?.suggestions.find((b) => b.key === openKey) ?? null;
  const go = (next: Screen) => { setScreen(next); window.scrollTo({ top: 0 }); };
  const openCard = (key: string) => { setOpenKey(key); go("card"); };
  const decide = (key: string, decision: ReviewDecision) => update((current) => ({
    decisions: { ...current.decisions, [key]: decision },
    stages: decision === "approved" && !current.stages[key] ? { ...current.stages, [key]: "to-contact" } : current.stages,
  }));

  return (
    <main id="main" className="services-main pf">
      <section className="pf-head">
        <p className="kicker"><DemoBadge kind={result?.mode === "live" ? "Live" : "Illustrative data"} /> Private preview for founding clients</p>
        <h1>Prospect Finder</h1>
        <p className="pf-lede">Tell us who you want as customers. Prospect Finder searches public sources, reads them, scores each business and suggests the best fits, with a source link on every fact. You review them and make contact yourself.</p>
        <p className="pf-never">Prospect Finder never sends messages or makes calls.</p>
        {result?.mode === "sample" && <p className="pf-sample"><strong>Sample data</strong>: these results use fictional businesses, because live search is not available right now.</p>}
        <ol className="pf-flow" aria-label="How a run works">
          {FLOW.map((step) => {
            const count = result?.stages.find((s) => s.stage === step)?.count;
            return <li key={step}><strong>{step}</strong>{count !== undefined && <span>{count}</span>}</li>;
          })}
        </ol>
        <nav className="pf-tabs" aria-label="Prospect Finder screens">
          {SCREENS.map((s) => (
            <button key={s.id} type="button" className={screen === s.id || (s.id === "results" && screen === "card") ? "is-active" : ""}
              aria-current={screen === s.id ? "page" : undefined} disabled={s.id !== "brief" && !result} onClick={() => go(s.id)}>{s.label}</button>
          ))}
        </nav>
      </section>

      {!ready ? null : screen === "brief" ? (
        <BriefScreen settings={settings} ranToday={ranToday} hasResult={Boolean(result)} onSeeResults={() => go("results")}
          onRun={(next) => { localStorage.setItem(RUN_KEY, new Date().toISOString()); setRanToday(true); update({ ...EMPTY, result: next }); go("results"); }} />
      ) : !result ? null : screen === "results" ? (
        <ResultsScreen result={result} decisions={saved.decisions} onOpen={openCard} onReport={() => go("report")} />
      ) : screen === "card" && open ? (
        <BusinessCard business={open} decision={saved.decisions[open.key]} note={saved.notes[open.key] ?? ""}
          onDecide={(d) => decide(open.key, d)} onNote={(n) => update((current) => ({ notes: { ...current.notes, [open.key]: n } }))} onBack={() => go("results")} />
      ) : screen === "review" ? (
        <ReviewScreen result={result} decisions={saved.decisions} onDecide={decide} onOpen={openCard} onNext={() => go("pipeline")} />
      ) : screen === "pipeline" ? (
        <PipelineScreen result={result} decisions={saved.decisions} stages={saved.stages} notes={saved.notes}
          onStage={(key, stage) => update((current) => ({ stages: { ...current.stages, [key]: stage } }))} onNote={(key, n) => update((current) => ({ notes: { ...current.notes, [key]: n } }))} onOpen={openCard} />
      ) : (
        <ReportScreen result={result} decisions={saved.decisions} stages={saved.stages} />
      )}
    </main>
  );
}

function BriefScreen({ settings, ranToday, hasResult, onRun, onSeeResults }: {
  settings: ProspectFinderSettings; ranToday: boolean; hasResult: boolean; onRun: (r: RunResult) => void; onSeeResults: () => void;
}) {
  const [brief, setBrief] = useState<Omit<Brief, "region">>(SAMPLE_BRIEF);
  const [region, setRegion] = useState<RegionId | "">(settings.region ?? "");
  const [problems, setProblems] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [token, setToken] = useState("");
  const [turnstileKey, setTurnstileKey] = useState(0);
  const [usedToday, setUsedToday] = useState(false);
  const needsToken = Boolean(process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!region) { setProblems(["Choose a region."]); return; }
    if (needsToken && !token) { setProblems(["Please complete the security check."]); return; }
    setBusy(true);
    setProblems([]);
    try {
      const outcome = await runProspectFinder({ ...brief, region }, token, settings);
      if (outcome.kind === "result") onRun(outcome.result);
      else { setProblems(outcome.messages); if (outcome.used) setUsedToday(true); }
    } finally {
      // Turnstile tokens are single-use: get a fresh one for any retry.
      setToken("");
      setTurnstileKey((key) => key + 1);
      setBusy(false);
    }
  }

  return (
    <section className="pf-screen pf-brief" aria-labelledby="pf-brief-title">
      <form className="pf-panel" onSubmit={submit} noValidate>
        <h2 id="pf-brief-title">Brief</h2>
        <label>Which kind of business do you want as customers?
          <input value={brief.sector} maxLength={80} onChange={(e) => setBrief({ ...brief, sector: e.target.value })} />
        </label>
        <label>What makes a good fit?
          <textarea rows={3} value={brief.idealCustomer} maxLength={300} onChange={(e) => setBrief({ ...brief, idealCustomer: e.target.value })} />
        </label>
        {settings.region ? (
          <p className="pf-fixed">Region: <strong>{REGIONS[settings.region].label}</strong></p>
        ) : (
          <fieldset>
            <legend>Where should we look?</legend>
            {(Object.keys(REGIONS) as RegionId[]).map((id) => (
              <label key={id} className="pf-choice"><input type="radio" name="region" value={id} checked={region === id} onChange={() => setRegion(id)} /> {REGIONS[id].label}</label>
            ))}
          </fieldset>
        )}
        <div className="pf-row">
          <label>Suggestions
            <select value={brief.maxResults} onChange={(e) => setBrief({ ...brief, maxResults: Number(e.target.value) })}>
              {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </label>
          <label>Type of business
            <select value={brief.businessType} onChange={(e) => setBrief({ ...brief, businessType: e.target.value as BusinessType })}>
              {(Object.keys(BUSINESS_TYPES) as BusinessType[]).map((id) => <option key={id} value={id}>{BUSINESS_TYPES[id].label}</option>)}
            </select>
          </label>
        </div>
        <p className="pf-hint">{BUSINESS_TYPES[brief.businessType].hint}.</p>
        <label>Town or area (optional)
          <input value={brief.town ?? ""} maxLength={60} placeholder="For example, Bolton" onChange={(e) => setBrief({ ...brief, town: e.target.value })} />
        </label>
        {problems.length > 0 && <ul className="pf-problems" role="alert">{problems.map((p) => <li key={p}>{p}</li>)}</ul>}
        {ranToday || usedToday ? (
          <div className="pf-limit">
            <p>You have used today&apos;s run. Prospect Finder allows one run per visitor per day.</p>
            {hasResult && <button type="button" className="button secondary" onClick={onSeeResults}>See today&apos;s results</button>}
          </div>
        ) : (
          <>
            <Turnstile onToken={setToken} resetKey={turnstileKey} />
            <button type="submit" className="button primary" disabled={busy || (needsToken && !token)}>{busy ? "Running…" : "Run Prospect Finder"}</button>
          </>
        )}
      </form>
      <aside className="pf-panel pf-rules" aria-labelledby="pf-rules-title">
        <h2 id="pf-rules-title">Built-in rules</h2>
        <ul>
          <li>Businesses only. Private individuals are never suggested.</li>
          <li>Published business contact details only.</li>
          <li>You choose the type of business. The sole-trader label follows that choice.</li>
          <li>Anything personal is removed.</li>
          <li>No LinkedIn data.</li>
          <li>No AI cold-calling, and the app never sends messages.</li>
          <li>One run per visitor per day.</li>
          <li>A source link on every fact.</li>
        </ul>
      </aside>
    </section>
  );
}

function ScorePill({ score }: { score: number }) {
  return <span className={`pf-score${score >= 75 ? " is-high" : ""}`} aria-label={`Score ${score} out of 100`}>{score}</span>;
}

const decisionLabel = (d?: ReviewDecision) => (d === "approved" ? "Approved" : d === "rejected" ? "Rejected" : "To review");

function ResultsScreen({ result, decisions, onOpen, onReport }: { result: RunResult; decisions: Record<string, ReviewDecision>; onOpen: (key: string) => void; onReport: () => void }) {
  return (
    <section className="pf-screen" aria-labelledby="pf-results-title">
      <div className="pf-screen-head">
        <h2 id="pf-results-title">Results</h2>
        {result.mode === "sample" && <p className="pf-sample"><strong>Sample data</strong></p>}
        <p>{result.suggestions.length} suggested for “{result.brief.sector}”, {REGIONS[result.brief.region].label}. {result.dropped.length} items were removed by the rules. <button type="button" className="pf-link" onClick={onReport}>See why in the report</button></p>
      </div>
      {result.suggestions.length === 0 && <p className="pf-panel">No business scored high enough. Try a broader brief tomorrow.</p>}
      <ul className="pf-cards">
        {result.suggestions.map((b) => (
          <li key={b.key} className="pf-panel pf-result">
            <div className="pf-result-top"><ScorePill score={b.score} /><span className="pf-status">{decisionLabel(decisions[b.key])}</span></div>
            <h3>{b.name}</h3>
            <p className="pf-town">{b.town}{b.soleTrader && <span className="pf-flag">Sole trader</span>}</p>
            {b.register && <p className="pf-register">{registerLabel(b)}</p>}
            <ul className="pf-reasons">{b.reasons.slice(0, 3).map((r) => <li key={r.text}>{r.text}</li>)}</ul>
            <button type="button" className="button secondary" onClick={() => onOpen(b.key)}>Open business card</button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function SourceLink({ url, name }: { url: string; name: string }) {
  return <NewTabLink href={url} className="pf-source">{name}</NewTabLink>;
}

function BusinessCard({ business, decision, note, onDecide, onNote, onBack }: {
  business: ScoredBusiness; decision?: ReviewDecision; note: string; onDecide: (d: ReviewDecision) => void; onNote: (n: string) => void; onBack: () => void;
}) {
  return (
    <section className="pf-screen" aria-labelledby="pf-card-title">
      <button type="button" className="pf-link pf-back" onClick={onBack}>← Back to results</button>
      <div className="pf-card-grid">
        <article className="pf-panel">
          <div className="pf-result-top"><ScorePill score={business.score} /><span className="pf-status">{decisionLabel(decision)}</span></div>
          <h2 id="pf-card-title">{business.name}</h2>
          <p className="pf-town">{business.town}{business.soleTrader && <span className="pf-flag">Sole trader: the details may relate to one person, so review with care</span>}</p>
          {business.register && <p className="pf-register">{registerLabel(business)}</p>}
          <table className="pf-facts">
            <caption className="sr-only">Facts about {business.name}, each with its source</caption>
            <thead><tr><th scope="col">Detail</th><th scope="col">Value</th><th scope="col">Source</th></tr></thead>
            <tbody>
              {business.facts.map((f) => (
                <tr key={`${f.kind}-${f.sourceUrl}-${f.value}`}><th scope="row">{f.label}</th><td>{f.value}</td><td><SourceLink url={f.sourceUrl} name={f.sourceName} /></td></tr>
              ))}
            </tbody>
          </table>
        </article>
        <aside className="pf-panel">
          <h3>Why it scored {business.score}</h3>
          <ul className="pf-reasons">
            {business.reasons.map((r) => <li key={r.text}><strong>+{r.points}</strong> {r.text}{r.sourceUrl && <> · <SourceLink url={r.sourceUrl} name="source" /></>}</li>)}
          </ul>
          <h3>Your review</h3>
          <div className="pf-actions">
            <button type="button" className={`button ${decision === "approved" ? "primary" : "secondary"}`} aria-pressed={decision === "approved"} onClick={() => onDecide("approved")}>Approve</button>
            <button type="button" className="button secondary" aria-pressed={decision === "rejected"} onClick={() => onDecide("rejected")}>Reject</button>
          </div>
          <label className="pf-note">Your note
            <textarea rows={3} maxLength={500} value={note} onChange={(e) => onNote(e.target.value)} />
          </label>
          <p className="pf-never">If you approve, contact them yourself using their published details. Prospect Finder does not contact anyone.</p>
        </aside>
      </div>
    </section>
  );
}

function ReviewScreen({ result, decisions, onDecide, onOpen, onNext }: {
  result: RunResult; decisions: Record<string, ReviewDecision>; onDecide: (key: string, d: ReviewDecision) => void; onOpen: (key: string) => void; onNext: () => void;
}) {
  const left = result.suggestions.filter((b) => !decisions[b.key]).length;
  return (
    <section className="pf-screen" aria-labelledby="pf-review-title">
      <div className="pf-screen-head">
        <h2 id="pf-review-title">Review</h2>
        <p>{left === 0 ? "Everything is reviewed." : `${left} still to review.`} Approved businesses move to your pipeline.</p>
      </div>
      <ul className="pf-review">
        {result.suggestions.map((b) => (
          <li key={b.key} className="pf-panel">
            <ScorePill score={b.score} />
            <div><h3>{b.name}</h3><p className="pf-town">{b.town}{b.soleTrader && <span className="pf-flag">Sole trader</span>}</p></div>
            <span className="pf-status">{decisionLabel(decisions[b.key])}</span>
            <div className="pf-actions">
              <button type="button" className="button secondary" onClick={() => onOpen(b.key)}>Card</button>
              <button type="button" className={`button ${decisions[b.key] === "approved" ? "primary" : "secondary"}`} aria-pressed={decisions[b.key] === "approved"} onClick={() => onDecide(b.key, "approved")}>Approve</button>
              <button type="button" className="button secondary" aria-pressed={decisions[b.key] === "rejected"} onClick={() => onDecide(b.key, "rejected")}>Reject</button>
            </div>
          </li>
        ))}
      </ul>
      <button type="button" className="button primary" onClick={onNext}>Go to your pipeline</button>
    </section>
  );
}

function PipelineScreen({ result, decisions, stages, notes, onStage, onNote, onOpen }: {
  result: RunResult; decisions: Record<string, ReviewDecision>; stages: Record<string, PipelineStage>; notes: Record<string, string>;
  onStage: (key: string, stage: PipelineStage) => void; onNote: (key: string, note: string) => void; onOpen: (key: string) => void;
}) {
  const approved = result.suggestions.filter((b) => decisions[b.key] === "approved");
  return (
    <section className="pf-screen" aria-labelledby="pf-pipeline-title">
      <div className="pf-screen-head">
        <h2 id="pf-pipeline-title">Pipeline</h2>
        <p>Follow up is yours: record what you did and where each business stands. Nothing is sent from here.</p>
      </div>
      {approved.length === 0 ? <p className="pf-panel">Approve businesses on the Review screen to add them here.</p> : (
        <div className="pf-columns">
          {PIPELINE_STAGES.map((stage) => {
            const items = approved.filter((b) => (stages[b.key] ?? "to-contact") === stage.id);
            return (
              <section key={stage.id} className="pf-column" aria-label={stage.label}>
                <h3>{stage.label} <span>{items.length}</span></h3>
                {items.map((b) => (
                  <article key={b.key} className="pf-panel pf-mini">
                    <button type="button" className="pf-link" onClick={() => onOpen(b.key)}>{b.name}</button>
                    <label>Stage
                      <select value={stages[b.key] ?? "to-contact"} onChange={(e) => onStage(b.key, e.target.value as PipelineStage)}>
                        {PIPELINE_STAGES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
                      </select>
                    </label>
                    <label>Note<textarea rows={2} maxLength={500} value={notes[b.key] ?? ""} onChange={(e) => onNote(b.key, e.target.value)} /></label>
                  </article>
                ))}
              </section>
            );
          })}
        </div>
      )}
    </section>
  );
}

function ReportScreen({ result, decisions, stages }: { result: RunResult; decisions: Record<string, ReviewDecision>; stages: Record<string, PipelineStage> }) {
  const sources = useMemo(() => [...new Map(result.suggestions.flatMap((b) => b.sources).map((s) => [s.url, s])).values()], [result]);
  const approved = result.suggestions.filter((b) => decisions[b.key] === "approved");
  return (
    <section className="pf-screen pf-report" aria-labelledby="pf-report-title">
      <div className="pf-screen-head">
        <h2 id="pf-report-title">Report</h2>
        <p>Run on {new Date(result.startedAt).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}, {result.mode === "live" ? "live search (Maps, Companies House and business websites)" : "sample data"}. <button type="button" className="pf-link" onClick={() => window.print()}>Print</button></p>
      </div>
      <div className="pf-report-grid">
        <article className="pf-panel">
          <h3>Brief</h3>
          <dl className="pf-dl">
            <dt>Looking for</dt><dd>{result.brief.sector}</dd>
            <dt>Good fit</dt><dd>{result.brief.idealCustomer || "Not given"}</dd>
            <dt>Region</dt><dd>{REGIONS[result.brief.region].label}</dd>
            <dt>Type of business</dt><dd>{BUSINESS_TYPES[result.brief.businessType]?.label ?? "Any"}</dd>
            {result.brief.town && <><dt>Town or area</dt><dd>{result.brief.town}</dd></>}
          </dl>
        </article>
        <article className="pf-panel">
          <h3>The run</h3>
          <dl className="pf-dl">
            {result.stages.map((s) => <div key={s.stage} className="pf-dl-row"><dt>{s.stage}</dt><dd>{s.count}</dd></div>)}
            <div className="pf-dl-row"><dt>Approved by you</dt><dd>{approved.length}</dd></div>
            {PIPELINE_STAGES.map((s) => <div key={s.id} className="pf-dl-row"><dt>{s.label}</dt><dd>{approved.filter((b) => (stages[b.key] ?? "to-contact") === s.id).length}</dd></div>)}
          </dl>
        </article>
      </div>
      <article className="pf-panel">
        <h3>Suggestions</h3>
        <div className="pf-table-scroll"><table className="pf-facts pf-summary">
          <thead><tr><th scope="col">Business</th><th scope="col">Town</th><th scope="col">Score</th><th scope="col">Your review</th></tr></thead>
          <tbody>{result.suggestions.map((b) => <tr key={b.key}><th scope="row">{b.name}{b.soleTrader && " (sole trader)"}</th><td>{b.town}</td><td>{b.score}</td><td>{decisionLabel(decisions[b.key])}</td></tr>)}</tbody>
        </table></div>
      </article>
      <article className="pf-panel">
        <h3>Removed by the rules ({result.dropped.length})</h3>
        <ul className="pf-dropped">{result.dropped.map((d, i) => <li key={`${d.what}-${i}`}><strong>{d.what}</strong>: {d.reason}</li>)}</ul>
      </article>
      <article className="pf-panel">
        <h3>Sources</h3>
        <ul className="pf-dropped">{sources.map((s) => <li key={s.url}><SourceLink url={s.url} name={s.name} /> <span className="pf-url">{s.url}</span></li>)}</ul>
      </article>
    </section>
  );
}
