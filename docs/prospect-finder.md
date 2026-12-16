# Prospect Finder (Stage 3): hidden preview

For a founding client: it takes a brief, searches public sources, reads them, scores each business
and suggests the best fits, with a source link on every fact. The owner reviews the suggestions and
makes contact themselves. **The app never sends messages and never makes calls.**

Flow: Brief → Search → Read → Score → Suggest → Review → Follow up.
Screens: Brief, Results, Business card, Review, Pipeline, Report.

## Hidden, and off by default
- Not in the navigation or the sitemap, and not linked from any page (tests check all three).
- Feature switch `NEXT_PUBLIC_PROSPECT_FINDER`, off unless exactly `on`. With it off,
  `/prospect-finder/` is not built at all: the page is `app/prospect-finder/page.pf.tsx`, which
  `next.config.ts` only treats as a page when the switch is on. No code or sample data ships.
- With it on, the page is `noindex, nofollow`. The Stage 1 guard test allows noindex only on
  `/live-demos/`, the 404 and `/prospect-finder/`.
- Preview locally: `NEXT_PUBLIC_PROSPECT_FINDER=on npm run dev`, then open `/prospect-finder/`.

## Fixed pipeline, controlled from our side
Shared TypeScript in `supabase/functions/_shared/prospect-finder/` runs unchanged in the website,
the edge functions and the tests:
- `provider.ts`: **Search** interface, `SampleSearchProvider` (fictional pages, the default) and
  `FirecrawlSearchProvider` (live web search; see "Live search with Firecrawl" below). Providers
  only gather pages; scoring stays with the Scorer and the guardrails run as for the sample data.
- `guardrails.ts`: **Read** plus every rule below.
- `scoring.ts`: **Score** interface, kept separate from the provider (a cheaper model later). Only
  `SampleRulesScorer` exists: every point has a reason and a source link.
- `openrouter-scorer.ts` + `questions.ts`: **Score** with OpenRouter's Decisions endpoint
  (`POST https://openrouter.ai/api/v1/decisions`), Gemini Decision 1 by default (decided by Alaa,
  16 Dec 2026). The brief becomes four typed questions per business: `is_business` (yes/no),
  `in_area` (yes/no), `fits_brief` (score, 5 ordered levels) and `has_published_contact` (yes/no).
  A "no" on `is_business` or `in_area`, a refusal or a missing answer drops the business. Points:
  fit 70, area 15, published contact 15, each with a source link. Only facts that passed the
  guardrails are sent; nothing personal and nothing from LinkedIn.
- `pipeline.ts`: runs Search → Read → Score → Suggest. Data is sample unless the settings choose
  live search, and live search is allowed only together with the OpenRouter scorer (only the model
  confirms that a page found on the web is a business in the area). A live scorer runs only when
  the settings choose OpenRouter.
- `settings.ts`: the switch, the region (a setting: `PROSPECT_FINDER_REGION`, unset means the brief
  asks), the scorer (`PROSPECT_FINDER_SCORER`, `sample` by default), the model
  (`PROSPECT_FINDER_MODEL`, the only place a model id is written; `google/gemini-decision-2` is
  switchable but not chosen), the data source (`PROSPECT_FINDER_SOURCE`), the live-search spend
  limits (`PROSPECT_FINDER_MAX_RESULTS`, `PROSPECT_FINDER_DAILY_RUNS`), other limits, and `NEVER` (no sending, no AI calling, no LinkedIn).
- `sample-data.ts`: fictional businesses only (`.example` websites, Ofcom drama phone numbers).

## Guardrails in code
Businesses only · published contact details only · sole traders flagged · anything personal dropped
(including free webmail addresses) · no LinkedIn data · no AI cold-calling and no sending · one run
per visitor per day (browser check, and `pf_run_claim` in the database) · a source link on every
fact (checked again by `assertSafe` before anything is shown, and by the database).

## Back end
- Migration `supabase/migrations/20261215120000_prospect_finder.sql`: **applied on 16 Dec 2026 at
  00:34 UTC.** `pf_clients`, `pf_runs`, `pf_businesses`, `pf_facts`, `pf_reviews`, `pf_pipeline`,
  `pf_run_log`, and `pf_run_claim()`. Row-level security on every table with no policies, so only
  the edge functions can use them. Facts must have an https source link that is not LinkedIn;
  there is no message or call table.
- Migration `supabase/migrations/20261216120000_prospect_finder_live_search.sql`: **written, NOT
  applied.** Lets `pf_runs.mode` be `live`, adds the live-run columns to `pf_run_log`, and adds
  `pf_live_run_claim()` and `pf_live_run_finish()` (service role only). Needed before live search.
- Edge function `prospect-finder-run`: **deployed.** Answers 404 unless the secret
  `PROSPECT_FINDER` is `on`. Network calls: Cloudflare Turnstile, this Supabase project, and only
  when chosen by the secrets, OpenRouter (scoring) and Firecrawl (live search). The changes in the
  live-search pull request reach it only when it is deployed again.
- Edge function `prospect-finder-review`: **not deployed yet.** Same 404 switch; no outside calls.

## Turning on OpenRouter scoring (Alaa's login and go)
Nothing calls OpenRouter or spends money until all of these are true:
1. The `prospect-finder-run` function is deployed and its secret `PROSPECT_FINDER` is `on`.
2. The secret `OPENROUTER_API_KEY` is set in Supabase > Edge Functions > Secrets. It is read only
   there, server-side; it is never in the repo, in browser code or in logs.
3. The secret `PROSPECT_FINDER_SCORER` is `openrouter` (optional `PROSPECT_FINDER_MODEL`).
Each run sends one request per business that passed the guardrails (at most a handful on the
sample data). The browser preview always uses the sample scorer.

## Live search with Firecrawl (Alaa's login and go)
`FirecrawlSearchProvider` turns the brief and region into one web search through Firecrawl's search
endpoint (`POST https://api.firecrawl.dev/v2/search`), asking for each page's content (markdown) in
the same call, so there is no second fetch per page. It:
- runs only in the `prospect-finder-run` edge function. The key is read there from the Supabase
  secret `FIRECRAWL_API_KEY`; it is never in the repo, in browser code or in logs (errors log the
  HTTP status only);
- keeps LinkedIn out before anything is fetched (`excludeDomains` in the request) and drops any
  LinkedIn URL that still comes back (`isLinkedIn`);
- returns pages with the source URL on every fact (name, website, what the page says). Social
  profiles are marked so the guardrails drop them; the OpenRouter scorer confirms each page is a
  business in the area, so live search runs only with that scorer.

When it is used: only when the secret `PROSPECT_FINDER_SOURCE` is exactly `live` **and**
`FIRECRAWL_API_KEY` is set (and `PROSPECT_FINDER_SCORER` is `openrouter`). Otherwise sample data, as
before. The browser preview always uses sample data.

Spend limits (secrets; no other figures are hard-coded):
- `PROSPECT_FINDER_MAX_RESULTS`: most search results per run. Default 10 (1 to 100).
- `PROSPECT_FINDER_DAILY_RUNS`: most live runs across the whole site in any 24 hours. Default 3;
  `0` stops live runs. Checked in the database (`pf_live_run_claim`, locked) after the brief passes
  its checks and before any Firecrawl call; at the limit the run stops with a plain message and
  makes no call.
- The one-run-per-visitor-per-day rule is unchanged and is checked first.

Run log: every live run adds a row to `pf_run_log` (kind `live`) with the time, the region, the
number of search results, the number of businesses scored and the Firecrawl credits used when the
API reports them (`creditsUsed`). No visitor hash, brief text or personal data is stored on it.
Cost guide from Firecrawl's docs: 2 credits per 10 search results plus 1 credit per page scraped,
so about 12 credits for a 10-result run.

## Waiting for Alaa (his login or decision)
- Go to merge the pull request (the switch stays off, so nothing appears on the live site).
- Decide the demo region (Greater Manchester or UK-wide), the Supabase plan and the Firecrawl plan.
  Scoring is decided (Gemini Decision 1 via OpenRouter); it waits for his key and his go.
- Apply the live-search migration, redeploy `prospect-finder-run`, deploy `prospect-finder-review`,
  then set the secrets
  `PROSPECT_FINDER`, optional `PROSPECT_FINDER_REGION`, and `PROSPECT_FINDER_CLIENT_KEY`
  (Supabase dashboard, his login).
- Decide how founding clients sign in; the review function uses a temporary shared key until then.
- Legal and data-protection sign-off before any real client data or live search: parked as the
  urgent golden rule for after the build.
