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
- `provider.ts`: **Search** interface, `SampleSearchProvider` (fictional pages, the default and the
  labelled fallback) and `AlexandriaProvider` (live search through Firecrawl Alexandria; see "Live
  search with Firecrawl Alexandria" below). Providers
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
  confirms that a place found is a business in the area). A live scorer runs only when
  the settings choose OpenRouter.
- `settings.ts`: the switch, the region (a setting: `PROSPECT_FINDER_REGION`, unset means the brief
  asks), the scorer (`PROSPECT_FINDER_SCORER`, `sample` by default), the model
  (`PROSPECT_FINDER_MODEL`, the only place a model id is written; `google/gemini-decision-2` is
  switchable but not chosen), the data source (`PROSPECT_FINDER_SOURCE`), the live-search spend
  limits (`PROSPECT_FINDER_MAPS_PAGES`, `PROSPECT_FINDER_CH_CHECKS`, `PROSPECT_FINDER_SITE_READS`,
  `PROSPECT_FINDER_DAILY_RUNS`), the business types (`BUSINESS_TYPES`), other limits, and `NEVER` (no sending, no AI calling, no LinkedIn).
- `sample-data.ts`: fictional businesses only (`.example` websites, Ofcom drama phone numbers).

## Guardrails in code
Businesses only · published contact details only · the business type chosen on the brief decides
what is kept, and the sole-trader label follows that choice (it never switches on by default) ·
anything personal dropped
(including free webmail addresses) · no LinkedIn data · no AI cold-calling and no sending · one run
per visitor per day (browser check, and `pf_run_claim` in the database) · a source link on every
fact (checked again by `assertSafe` before anything is shown, and by the database).

## Back end
- Migration `supabase/migrations/20261215120000_prospect_finder.sql`: **applied on 16 Dec 2026 at
  00:34 UTC.** `pf_clients`, `pf_runs`, `pf_businesses`, `pf_facts`, `pf_reviews`, `pf_pipeline`,
  `pf_run_log`, and `pf_run_claim()`. Row-level security on every table with no policies, so only
  the edge functions can use them. Facts must have an https source link that is not LinkedIn;
  there is no message or call table.
- Migration `supabase/migrations/20261216120000_prospect_finder_live_search.sql`: **applied on
  16 Dec 2026.** Lets `pf_runs.mode` be `live`, adds the live-run columns to `pf_run_log`, and adds
  `pf_live_run_claim()` and `pf_live_run_finish()` (service role only).
- Migration `supabase/migrations/20261216170000_prospect_finder_alexandria.sql`: the business type and
  town on `pf_runs`; the Companies House result (`register`) and size on `pf_businesses`, with
  `unregistered` as a business type; the `business-address` and `rating` fact kinds; and
  `credits_by_source` on `pf_run_log`, written by a new five-argument `pf_live_run_finish()`.
- Edge function `prospect-finder-run`: **deployed.** Answers 404 unless the secret
  `PROSPECT_FINDER` is `on`. Network calls: Cloudflare Turnstile, this Supabase project, and only
  when chosen by the secrets, OpenRouter (scoring) and Firecrawl (live search through Alexandria).
- Edge function `prospect-finder-review`: **not deployed yet.** Same 404 switch; no outside calls.

## Turning on OpenRouter scoring (Alaa's login and go)
Nothing calls OpenRouter or spends money until all of these are true:
1. The `prospect-finder-run` function is deployed and its secret `PROSPECT_FINDER` is `on`.
2. The secret `OPENROUTER_API_KEY` is set in Supabase > Edge Functions > Secrets. It is read only
   there, server-side; it is never in the repo, in browser code or in logs.
3. The secret `PROSPECT_FINDER_SCORER` is `openrouter` (optional `PROSPECT_FINDER_MODEL`).
Each run sends one request per business that passed the guardrails (at most a handful on the
sample data). The browser preview always uses the sample scorer.

## Live search with Firecrawl Alexandria
Alaa's rule (16 Dec 2026): Firecrawl Alexandria is the main data source, and open-web search comes
second. The first live test (16 Dec, 15:07) used plain Firecrawl web search and found 10 web pages
but only 1 business for all of Greater Manchester, a directory listing. The plain web search is no
longer used. `AlexandriaProvider` runs three steps, all through one Firecrawl endpoint,
`POST https://api.firecrawl.dev/v2/scrape`. An `alexandria` body
(`{"alexandria": {"provider", "capability", "options"}}`) runs a provider capability, with the
result in `data.alexandria[0]` and its `creditsCost`. A `url` body reads one web page.

1. **Maps**: provider `firecrawl-maps`, capability `businesses/search` (10 credits a page, up to 20
   places). Options: `query` "<trade> in <town or region>" (for example "plumbers in Bolton"),
   `country` "gb", `locality` the town when the brief gives one, `include_opening_hours` false.
   For Greater Manchester the search is also held to a 25 km circle around Manchester city centre,
   because UK addresses do not say "Greater Manchester". It pages with `next_cursor` up to the page
   limit and de-duplicates by `feature_id`. It keeps only places whose `business_status` is
   `operational`. Each place gives its name, categories, town, phone, website and rating with
   review count, sourced to its Maps link. The street address is kept only for registered
   companies, because a trader's address may be their home.
2. **Companies House**: provider `find-and-update-company-information-service-gov-uk`, capability
   `companies/advanced_search` (5 credits a search). One search per place, in Maps order, up to the
   limit. Options: `name_includes` (the name without its legal ending), `registered_office_contains`
   (the town from the Maps address) and `statuses` `["active"]`. An exact name match is a
   registered company, shown with its status and registered office, sourced to the Companies House
   record. No match is labelled "Not on Companies House": probably a sole trader or partnership, but
   this is never stored or shown as a fact. Places beyond the limit are "Companies House not checked".
   The size comes from the accounts category (micro-entity or small) when the record shows one.
   Advanced search does not currently return it, so sizes show "Not known" for now.
3. **The business's own website**: Firecrawl scrape (markdown, main content), up to the read limit.
   It never reads LinkedIn or a social profile. It keeps what the site says, plus a business email
   only if it is a role mailbox (info@, enquiries@ and so on) at the site's own domain. These facts
   are sourced to the website.

At most 20 businesses go on to scoring in one run. Scoring is unchanged: Gemini Decision 1 through
OpenRouter scores the Maps, Companies House and website facts.

**Business type** (Alaa's change). The brief asks for "Solo traders", "Micro businesses", "Small
businesses" or "Any" (the default):
- Solo traders keeps the businesses not on Companies House, and labels them "Sole trader".
- Micro and Small keep registered companies. A known size that does not match is left out; an
  unknown size is kept and labelled "Not known".
- Any keeps everything, each with its Companies House label.

The sole-trader label no longer switches on by default. The brief also has an optional "Town or
area" box.

It runs only in the `prospect-finder-run` edge function. The key is read there from the Supabase
secret `FIRECRAWL_API_KEY`, and it is never in the repo, in browser code or in logs. Errors log the
HTTP status only. It is used only when the secret `PROSPECT_FINDER_SOURCE` is exactly `live`
**and** `FIRECRAWL_API_KEY` is set (and `PROSPECT_FINDER_SCORER` is `openrouter`). Otherwise it uses
sample data, labelled "Sample data".

Spend limits (secrets; the defaults apply when they are unset):
- `PROSPECT_FINDER_MAPS_PAGES`: Maps pages per run. Default 3, which is up to 60 places and about
  30 credits.
- `PROSPECT_FINDER_CH_CHECKS`: Companies House searches per run. Default 10, which is 50 credits.
- `PROSPECT_FINDER_SITE_READS`: websites read per run. Default 10, which is about 10 credits.
- `PROSPECT_FINDER_DAILY_RUNS`: most live runs across the whole site in any 24 hours. Default 3;
  `0` stops live runs. The database checks this (`pf_live_run_claim`, locked) before any Firecrawl
  call, and at the limit the run stops with a plain message.
- The one-run-per-visitor-per-day rule is unchanged and is checked first.

At the defaults a run costs at most about 90 credits (30 + 50 + 10), and 3 runs a day cost at most
about 270.

Run log: every live run adds a row to `pf_run_log` (kind `live`). It records:
- the time and the region;
- the number of Maps places found and the number of businesses scored;
- the credits used, in total and in `credits_by_source` (Maps, Companies House, websites, as
  Firecrawl reports them, with the number of calls to each and whether every call reported its
  credits).

No visitor hash, brief text, business name or personal data is stored on it.

## Waiting for Alaa (his login or decision)
- Live search is on (16 Dec 2026), through Alexandria since the change above. Alaa runs the live
  tests himself.
- Decide the demo region (Greater Manchester or UK-wide), the Supabase plan and the Firecrawl plan.
- Deploy `prospect-finder-review` and set `PROSPECT_FINDER_CLIENT_KEY` (Supabase dashboard, his login).
- Company size: Companies House advanced search does not return the accounts category. Telling
  micro from small would need one company-profile lookup per registered company (Alexandria
  `companies/company`), which has a cost of its own.
- Decide how founding clients sign in; the review function uses a temporary shared key until then.
- Legal and data-protection sign-off before any real client data or live search: parked as the
  urgent golden rule for after the build.
