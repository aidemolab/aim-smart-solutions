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
- `provider.ts`: **Search** interface. Only `SampleSearchProvider` exists. A Firecrawl provider
  would only gather pages, run only in an edge function and refuse LinkedIn URLs first.
- `guardrails.ts`: **Read** plus every rule below.
- `scoring.ts`: **Score** interface, kept separate from the provider (a cheaper model later). Only
  `SampleRulesScorer` exists: every point has a reason and a source link.
- `pipeline.ts`: runs Search → Read → Score → Suggest, and refuses anything but sample mode.
- `settings.ts`: the switch, the region (a setting: `PROSPECT_FINDER_REGION`, unset means the brief
  asks), limits, and `NEVER` (no sending, no AI calling, no LinkedIn).
- `sample-data.ts`: fictional businesses only (`.example` websites, Ofcom drama phone numbers).

## Guardrails in code
Businesses only · published contact details only · sole traders flagged · anything personal dropped
(including free webmail addresses) · no LinkedIn data · no AI cold-calling and no sending · one run
per visitor per day (browser check, and `pf_run_claim` in the database) · a source link on every
fact (checked again by `assertSafe` before anything is shown, and by the database).

## Back end: written, NOT applied or deployed
- Migration `supabase/migrations/20261215120000_prospect_finder.sql`: `pf_clients`, `pf_runs`,
  `pf_businesses`, `pf_facts`, `pf_reviews`, `pf_pipeline`, `pf_run_log`, and `pf_run_claim()`.
  Row-level security on every table with no policies, so only the edge functions can use them.
  Facts must have an https source link that is not LinkedIn; there is no message or call table.
- Edge functions `prospect-finder-run` and `prospect-finder-review`: answer 404 unless the secret
  `PROSPECT_FINDER` is `on`; sample mode only; the only network calls are Cloudflare Turnstile and
  this Supabase project.

## Waiting for Alaa (his login or decision)
- Go to merge the pull request (the switch stays off, so nothing appears on the live site).
- Decide the demo region (Greater Manchester or UK-wide), the scoring model, the Supabase plan and
  the Firecrawl plan. Until then only sample data runs.
- Apply the migration and deploy the two functions in the London project, then set the secrets
  `PROSPECT_FINDER`, optional `PROSPECT_FINDER_REGION`, and `PROSPECT_FINDER_CLIENT_KEY`
  (Supabase dashboard, his login).
- Decide how founding clients sign in; the review function uses a temporary shared key until then.
- Legal and data-protection sign-off before any real client data or live search: parked as the
  urgent golden rule for after the build.
