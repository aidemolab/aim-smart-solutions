# Decisions

Lasting decisions for the AIM Smart Solutions website. Newest last. Add to this file rather
than rewriting history; if a decision changes, add a new entry that replaces the old one.

## Hosting and build
- **Static export on GitHub Pages.** `next build` writes `out/`; `.github/workflows/pages.yml`
  deploys it on every push to `main`. Live at https://aimsmartsolutions.tech (DNS switched
  2026-10-22). `PAGES_PREVIEW=true` builds for the old github.io preview path.
- **Trailing slashes.** Every route is a folder (`/about/`), so internal links end in `/`.
- **Pull requests are checked** by `.github/workflows/ci.yml` (lint, build, tests).

## Forms and back end
- **Forms call Supabase Edge Functions directly** from the browser with the public anon key:
  `submit-enquiry` (enquiry), `save-service-request` (instant quote), `appointment-booking`
  (availability and booking). Secrets live only in Supabase function settings.
- **Old-site functions removed** (2026-10-24): `save-business-enquiry`, `vapi-outbound-call`
  and `test-ionos-smtp` served only the old ChatGPT Sites version and are deleted from Supabase.
- **Spam protection:** a hidden honeypot field (`website`) on every form, daily limits in
  `submit-enquiry`, and Cloudflare Turnstile once its keys are added.
- **The AI call-back is off** until Turnstile keys are added. Without a site key the enquiry
  form shows no Urgent option, and the site must not describe the call as working.
- **AI call cost caps** (in `submit-enquiry`, table `call_log`, function `call_claim`): each
  call lasts at most 180 seconds; at most 10 calls a UTC day site-wide, one per number in any
  24 hours, two per IP a day, UK (+44) numbers only. Over a cap there is no call, but the
  enquiry is still saved and both emails still go.
- **Emails** are sent through IONOS SMTP from enquiry@aimsmartsolutions.tech. Delivery can be
  checked read-only with `npm run check-test-emails`.

## Site structure and content (2026-10-22)
- **Three pillars** organise the services. Service URLs do not change.
  - Win More Customers: AI Voice Agents, AI Sales & Marketing.
  - Save Time: Business Process Automation, AI Smart Apps.
  - Decide Better: Data & Dashboards, AI & Data Training, AI Consultancy.
- **One main call to action:** "Book a Free AI Opportunity Call" → `/book-appointment/`.
- **Demo badges:** every demo is labelled "Live" (works for real) or "Illustrative data"
  (fictional sample data).
- **Built-in demos run in the browser only** and store nothing.
- **Honesty rules:** no testimonials, client logos, savings figures or performance claims,
  and no invented facts.
- **Founder name on the site:** Alaa Mostafa (PhD in Semiconductor Physics).

## Quality (2026-10-22)
- **Automated checks** in `tests/quality.test.mjs` run on every PR: unique titles and meta
  descriptions, Open Graph image and canonical URL on every page, no broken internal links or
  images, sitemap, robots.txt, custom 404, the main call to action on every page, demo badges
  and the honesty rules.
- **Images** are small WebP files (`aim-logo.webp`, `alaa-mostafa.webp`); the sharing image is
  an AIM-branded `og-v2.png` (1200×630; renamed from `og.png` so LinkedIn and others refetch it).
- **Performance:** accessibility and SEO score 100. Mobile performance is limited mainly by the
  Next.js/React JavaScript every page loads; inlining CSS was tried and made it worse, so it
  is off.

## External demo apps (2026-10-22)
- Four demo apps live in their own `aidemolab` repos and deploy to `aidemolab.github.io/<repo>/`
  with a Pages workflow: pharma, `aim-supplier-risk-demo` (Data & Dashboards),
  `aim-sales-lead-scoring-demo` (Sales & Marketing) and `aim-property-investment-demo`
  (Smart Apps). The main site only links to them, badge "Illustrative data".
- They contain no API keys and no server code; any "AI" behaviour is rule-based and labelled so.
- The property demo carries "Not investment advice" and uses clearly fictional addresses.
- The demo repos are also edited in Google AI Studio (two-way sync), so keep changes small
  and expect AI Studio commits on `main`.
- The in-site Business Performance Dashboard was removed in favour of the Supplier Risk app.

## Live database for the data demos (2026-10-22)
- The three data apps (Supplier Risk, Sales Lead Scoring, Property Investment) run on a live
  database in the **AIM Pharmaceutical AI Demo** Supabase project (`xlxyphqzdzhipmllhxaq`),
  never the customer project. Source: `demo-apps-backend/` (schema, seed data, Edge Function).
- Each browser gets a random session id (localStorage). Visitors see the sample rows plus their
  own, can add, edit and delete their own rows (max 50 per table) and reset to the sample data.
  Sample rows are read-only. Rows older than 24 hours are deleted hourly (pg_cron).
- Reads use Row Level Security (the `x-demo-session` header). All writes go through one Edge
  Function (`demo-data`): origin lock to `https://aidemolab.github.io`, field validation and size
  limits, and a daily limit per IP (120) and overall (3000). No secret keys are in browser code.
- Main-site badge for these three apps is **Live**; the pharma app stays **Illustrative data**.
  Every app says the sample data is fictional and not to enter personal or confidential data.

## Appointment reminders (2026-10-22)
- `send-appointment-reminders` requires the `x-cron-secret` header (Supabase secret
  `REMINDERS_CRON_SECRET`, same value in Vault as `reminders_cron_secret`); no JWT.
- pg_cron job `appointment-reminders-hourly` (minute 5) calls it via pg_net. One customer and one
  business reminder per appointment, sent when the appointment is 2 to 24 hours away; each flag is
  claimed before sending (no duplicates) and released if sending fails.

## Demo video files (2026-10-23)
- Every demo video and poster in `public/assets/videos/` has its version in the file name
  (e.g. `pharma-demo-v5.mp4`, `pharma-demo-v5-poster.jpg`, `supplier-risk-v2.mp4`), so browsers
  and the CDN never serve a cached older cut. A new cut gets a new name; old names are removed.

## Keyword demo: real UK trend data (2026-10-23)
- The AI Content & Keyword Generator first calls the `keyword-trends` Edge Function (demo project
  `xlxyphqzdzhipmllhxaq`, no JWT): Google Trends related queries via Firecrawl (`firecrawl-trends`,
  geo GB, last 12 months), seeded with the visitor's business type. Source:
  `demo-apps-backend/supabase/functions/keyword-trends/` and `keyword_trends.sql`.
- Noise is removed before showing: a blocklist (brands, retailers, closures, news, jobs, courses)
  plus one AI pass that keeps only generic, commercially useful phrases. The filtered phrases are
  passed to `content-generator` as `trendKeywords` and shape the keyword ideas and posts.
- Shown as "UK search popularity (0-100, last 12 months)" and "Rising searches", labelled as
  popularity scores, never search volumes.
- Protection: origin lock, 20 lookups per IP per UTC day, each seed cached 24 hours in
  `keyword_trends_cache`, at most 100 Firecrawl calls per UTC day. On any failure or the cap the
  page falls back to AI-only keyword ideas with a short note. `FIRECRAWL_API_KEY` lives only as a
  Supabase secret in the demo project.

## AI Voice Agents explainer video (2026-10-24)
- The AI Voice Agents page has an animated concept explainer (`voice-agents-v1`), not a recording:
  the calls are simulated chat bubbles on a phone, marked "Illustrative example" on screen. It is
  labelled "Watch the 1-minute explainer" on the service page and in the `/services/` pop-up.
- Source: `video/voice-agents/scenes.html` (drawn by `render(t)`), captured frame by frame by
  `video/voice-agents/capture.cjs`, then finished with `video/finish.py` (Jamie voiceover, captions,
  end card with `--card-head` and `--card-site`). Lines: `video/voice-agents/lines.txt`.

## Business Process Automation demo video (2026-10-24)
- The Business Process Automation page features `automation-demo-v1` (set as the enquiry-journey
  demo's `video`, so it shows on the service page and in the `/services/` pop-up).
- S3 records the real `/business-enquiry/` page, but on a local build with Cloudflare's invisible
  always-pass test Turnstile key, and the `submit-enquiry` call is answered with the live
  function's exact success response. The live form is behind Turnstile, which an automated
  browser must not get past, so no real enquiry is saved and no email is sent while recording.
  The steps panel shows only what `submit-enquiry` really does (save, customer email, owner
  email) with its real subjects and wording.
- Source: `video/automation/` (`scenes.html` + `capture.cjs` for S1, S2 and S4, `record.cjs` for
  S3, `assemble.sh` to join them, `lines.txt` for `video/finish.py`).

## Video Production and Course Design & Build services (2026-10-27)
- Two services added, now nine: **Video Production** (Win More Customers, after AI Sales & Marketing)
  and **Course Design & Build** (Decide Better, after AI & Data Training). Each pillar gained one
  "pain" line.
- Video Production's proof is the existing AIM videos (`videoExamples` in `lib/demos.ts`), labelled
  as an animated explainer or demo walkthroughs. They are our own demos, not client work.
- Course Design & Build links the existing AI Skills Taster demo. "More than 20 years in education
  and training" is the owner's own statement; the site gives no other figures or client names.

## Four pillars and pillar pages (2026-10-30)
- The services are now grouped into four pillars: Win More Customers, Save Time, Decide Better and
  **Train Your Team**. Train Your Team holds AI & Data Training and Course Design & Build, which
  move out of Decide Better (this replaces the grouping in the 2026-10-27 entry). Decide Better
  keeps Data & Dashboards and AI Consultancy.
- Why: training is AIM's differentiator. Not every builder is a trainer; AIM builds the solution
  and makes sure the team can use it, so training gets its own pillar instead of sitting inside
  Decide Better.
- Train Your Team's copy reuses existing wording only: promise "Help your team use AI with
  confidence"; the intro and its two pain lines come from Decide Better's old copy.
- Structure: Home → pillar pages → service pages. Pillar pages are `/services/<pillar-id>/`
  (generated by `app/services/[slug]/page.tsx` with `app/services/PillarPage.tsx`), each with
  its own title, description, og-v2.png and BreadcrumbList JSON-LD, and listed in the sitemap.
- Homepage pillar cards have one link each, the pillar title, to its pillar page. Services on the
  card are plain text, so each card has exactly one link.
- Service page breadcrumb: Home › Pillar › Service, the pillar linking to its pillar page, with
  matching BreadcrumbList JSON-LD. "Also in [pillar]" is unchanged.
- The Services menu, the footer columns and the Live demos sections link pillar headings to the
  pillar pages. Live demos are grouped by pillar; a demo used by two pillars (the enquiry
  journey) appears under both.
- `/services/` stays as the overview, each pillar section links to its pillar page, and the
  `#win-more-customers`, `#save-time`, `#decide-better` (and new `#train-your-team`) anchors work.
- `tests/quality.test.mjs` checks every internal link and `#anchor` in the export, and that each
  service is linked from its pillar page and the Services menu.

## Homepage sections moved; Live demos by service (2026-10-30)
- The homepage now runs: hero, pillar cards, "A strong fit?", FAQ, call to action. Its "See the
  solutions working" button goes to the live journeys on the AI Voice Agents page.
- AI Voice Agents tells one story: the pain ("The cost of waiting"), what the service does, the
  offer ("The AI Receptionist package", which names what the package adds rather than repeating
  the page), the proof (the explainer video and the three live journeys: instant response,
  quotation-ready request, booking), then the booking call to action. Its `demos` list is those
  three journeys.
- Business Process Automation already shows the quotation-ready journey as its "Instant quote
  request" demo.
- "How I work" lives only on the About page, reworded as "How we work" (AIM).
- About page: the "See it working before you decide" section is removed and the closing call to
  action is "Talk to us". "AI Lab" is no longer used anywhere; the page is "Live demos".
- `/live-demos/` is organised by service, in pillar order, with a pillar label above each group and
  a quick-jump list at the top. Each service shows the demos from its own "Try it" section
  (`service.demos`). The three journeys appear under both AI Voice Agents and Business Process
  Automation because both pages use them. Video Production shows its video examples; Course
  Design & Build points to the AI Skills Taster under AI & Data Training instead of repeating it.

## Contact section (2026-10-30)
- `/book-appointment/`, `/business-enquiry/` and `/instant-quote/` belong to the Contact section
  but keep their URLs (the booking link is shared on LinkedIn), so no redirects are needed.
- Each shows "← Back to Contact", the breadcrumb Home › Contact › page, and matching BreadcrumbList
  JSON-LD (`app/components/ContactCrumbs.tsx`). "Contact" is highlighted in the desktop and mobile
  menus on all four Contact pages.
- The booking page says "Talk directly with the person who builds your solution, not a sales team".

## Homepage trimmed; FAQ on Contact; no header booking button on the booking page (2026-10-30)
- The homepage is exactly: hero, the four pillar cards, footer. The reasons strip, "Explore all
  services / Try the live demos" line, "A strong fit?" and the closing call to action are removed.
  "A strong fit?" is dropped because About's "Who AIM works with" already says the same.
- The FAQ ("Clear answers. No hard sell.") moves to the Contact page, below the three contact
  options, so people see it before they book.
- The header "Book a Free AI Opportunity Call" button (top bar and mobile menu) is hidden on
  `/book-appointment/` only, where it would reload the same page.

## New hero, "practical" retired, og-v3 share image (2026-10-30)
- Homepage hero eyebrow: "Smart AI solutions that help businesses grow" (changed 2026-10-31); headline "AI that grows
  your business. Built for you. Taught to you."; the four-pains subheading; buttons "Book a Free AI
  Opportunity Call" (/book-appointment/) and "Try a live demo" (/live-demos/); the three ticks.
- The hero is text-only. The planned promo video (aim-promo-v2) was not available to check, so it is
  not embedded; any promo video must first be checked for out-of-date wording ("practical", three
  pains/pillars) or footage of the old site.
- The pillar section and /services/ heading now say "four everyday pains", matching the hero.
- "Practical" is no longer used anywhere on the site, as branding or as ordinary English; a test
  fails if it returns.
- Share image: every page uses `og-v3.png` (new tagline). `og-v2.png` stays in `public/` so old
  shared links keep their image.

## New pages open at the top (2026-10-30)
- Clicking through to a pillar, service or Contact page opened it scrolled down, with the breadcrumb
  under the sticky header. Two causes: `html{scroll-behavior:smooth}` without Next.js's
  `data-scroll-behavior="smooth"` opt-in (Next's scroll-to-top animated, then it scrolled the new
  content to the window top, under the header), and Next keeping the old position after a small
  scroll.
- Fix: `data-scroll-behavior="smooth"` on `<html>`, and `app/components/ScrollToTop.tsx`, which
  scrolls to the top after each page change except `#anchor` links and Back/Forward (so Back still
  returns to where the visitor was).

## /services/ is the overview and video page; Live demos removed (2026-10-30)
- Replaces the Live demos layouts above. `/services/` shows the four pillars in order (number,
  title linking to the pillar page, tagline, pain lines), then each service: name, one-line
  description, its demo video(s) as "Watch the demo video" buttons (pop-up player), and
  "Explore [service] →". No try buttons, forms, contact pages or badges here: these are videos,
  and each service page keeps its own badged, interactive demo. Course Design & Build points to the
  AI Skills Taster video under AI & Data Training. Videos per service: `serviceVideos` in
  `lib/demos.ts`.
- The enquiry, quote and booking pages are AIM's real contact pages, not demos.
- `/live-demos/` is only a redirect to `/services/` (instant in the browser, with a meta refresh
  without JavaScript; old `#demos-<service>` anchors land on `#service-<service>`). It is not in the
  sitemap, is marked noindex, and nothing links to it. "Live demos" is gone from the menus, footer
  and 404 page; the hero's "Try a live demo" button goes to `/services/`.

## Site audit: one job per service, demos and videos (2026-10-30)
- Contact forms (enquiry, quote, booking) are never shown as demos: the AI Voice Agents journey
  cards and the Business Process Automation enquiry journey are gone, and the enquiry and quote
  pages no longer call themselves demonstrations.
- One job per service: Voice Agents = calls (its cost-of-waiting points are all about calls); Sales
  & Marketing = getting found (content, keywords, social posts); Business Process Automation = admin
  workflows; Smart Apps = tools that save your team time; Data & Dashboards = your numbers;
  Consultancy = where AI helps; Training and Course Design = skills. Win More Customers and Save Time
  pain lines follow these jobs.
- Demos and videos per service live in `serviceVideos` (`lib/demos.ts`), used by both /services/ and
  the service pages, so they always match: Voice Agents explainer; Content & Keyword Generator (video
  + built-in tool); Video Production showreel; BPA demo video; Pharmaceutical app (video + Try it);
  Data & Dashboards: Supplier Risk, Sales Lead Scoring and Property Investment (video + Try it each);
  Opportunity Score (video + built-in tool); Skills Taster (Course Design points to it). Sales Lead
  Scoring and Property Investment moved to Data & Dashboards.
- Video Production's showreel (`showreel-v2`, 34 s, 16:9 and `showreel-v2-1x1` 1:1; see "Showreel v2"
  below) replaced the silent `showreel-v1`.
- Every service page: hero → how it helps → benefits → use cases and what's included → demo →
  "Could [service] help?" → "Also in [pillar]" → previous/next. The hero button always scrolls to
  #demo ("Try the live demo", or "Watch the demo" on video-only pages). AI Voice Agents keeps its
  cost-of-waiting opener and the AI Receptionist offer before the demo.
- Positioning: "solo traders and small businesses" replaces "UK service businesses", "SMEs" and
  "small and growing service businesses".
- The shared demo bar (`public/assets/aim-demo-bar.js`) says "← Back to AIM Smart Solutions" and
  goes to each app's service page; "All services and demos" goes to /services/.
- Homepage only: the header "Book a Free AI Opportunity Call" fades out while the hero's own booking
  button is on screen and returns once the visitor scrolls past it (hidden from clicks and
  keyboard while faded). The hero's secondary button is "Watch our demos →" (/services/).

## Final fixes from the screenshot review (2026-10-30)
- Contact forms use real-form wording: the enquiry button is "Send my enquiry".
- The quote form lists the nine services grouped by pillar, plus "Not sure yet / something else".
  The names are sent as they appear, so the quote emails show them. At most 6 can be chosen,
  because the save-service-request function keeps 6 services per request.
- Booking: the first availability request after a quiet spell can take over 10 seconds (the
  Google Apps Script calendar behind GOOGLE_BOOKING_URL warms up). After 8 seconds, or on failure,
  the page shows "We couldn't load the available times. Please try again or email
  enquiry@aimsmartsolutions.tech." with a "Try again" button; times that arrive later still appear.
- Course Design & Build shows the AI Skills Taster video on its page and its /services/ card.
  Video Production's button is "Watch our showreel".
- Every demo video has a branded cover (AIM logo, service, title, a subtitle for that service).
- Header booking button reads "Book a call" under 768px wide. Homepage pillar cards have the same
  spacing around the divider. Form text areas use the site font.

## Booking kept warm; quote form takes all 10 options (2026-10-30)
- `.github/workflows/warm-booking.yml` asks the appointment-booking function for available times
  every 10 minutes between 07:00 and 22:00 UK time, so the Google Apps Script calendar behind it
  stays warm and the first visitor's load is about 2 seconds. It uses only the public Supabase URL
  and anon key; a slow or failed call logs a warning instead of failing.
- Booking page: after 8 seconds it shows "Still loading available times…" with the email address
  below; times still appear when they arrive. "We couldn't load the available times" and "Try
  again" appear only when the request actually fails.
- `save-service-request` (Supabase, version 17) now keeps up to 10 services per request, so the
  quote form has no limit: all nine services plus "Not sure yet" can be chosen.

## Location only in the footer and on Contact (2026-10-31)
- "Bolton, Greater Manchester" appears only in the site-wide footer and on the Contact page (and in
  the privacy policy's data-controller line, which must name where the business is based).
- No location in the homepage or About hero, the site-wide default meta description, or share text.

## Link rules (2026-10-31)
- Pages on aimsmartsolutions.tech and the demo apps (aidemolab.github.io), including the demo bar's
  "← Back to [service]", "All services" and "Book a call": same tab.
- Any other website: new tab via `NewTabLink` (`target="_blank"`, `rel="noopener noreferrer"`,
  a small ↗ and a hidden "(opens in a new tab)"). mailto: and tel: have no target. Same-page
  anchors unchanged. A test in `tests/quality.test.mjs` checks every exported page.
- Exception (2026-10-31): links inside a form, or directly under one, where a visitor may have typed
  something, open in a new tab with the same ↗ and label (`NewTabLink` with `className="form-link"`).
  Applies to the privacy links under the booking, enquiry and quote forms and the AI Content &
  Keyword Generator (all via `PrivacyNote`), and under the "Add" forms in the Supplier Risk, Sales
  Lead Scoring and Property Investment apps. The link-rules test enforces it.

- Footer social links (2026-10-31): LinkedIn (linkedin.com/company/aimsmartsolutionsuk, the public page: the posts URL sends signed-out visitors to a sign-up wall) and Facebook
  (facebook.com/aimsmartsolutions.tech) as small icons side by side under the email address
  (`SOCIAL` in `lib/site.ts`). New tab, rel="noopener noreferrer", hidden label "AIM Smart Solutions on
  LinkedIn/Facebook (opens in a new tab)". Icon-only, so no ↗; the link-rules test allows that for these
  two only and checks both are in the footer of every page.

## Showreel v2 with Jamie voiceover (2026-10-31)
- `showreel-v2` (34.2 s, 16:9 and 1:1) replaces the silent v1 on Video Production and /services/.
  Jamie voiceover (ElevenLabs voice llNlEi50DSCIEuoOIaH7, eleven_multilingual_v2, default
  settings), burned-in captions, finished with `video/finish.py` (-16 LUFS, no music).
- Script: "Customers decide in seconds whether a business looks right for them. A short video can
  show them exactly what you do. At AIM Smart Solutions, we create promo, demo and explainer videos
  for any business, with the script, voiceover and captions included. Every demo video on our
  website was made this way, from AI voice agents and smart apps to live dashboards and training.
  Ready for your website, LinkedIn and social media. Want a video that shows what you do? Book a
  free AI Opportunity Call at aimsmartsolutions.tech."
- Cut to the narration: AIM title card; Property dashboard; Voice Agents explainer; Property what-if;
  then each demo on its word (voice agents call, Pharmaceutical app, Supplier Risk dashboard, Skills
  Taster); Supplier what-if; end card "Book a free AI Opportunity Call / aimsmartsolutions.tech".
- Clips are fresh caption-free recordings (video/*.spec.ts) plus the clean Voice Agents scenes,
  because v1's clips had the old narration's captions burned in.

## One demo bar in every demo app (2026-10-31)
- All 4 demo apps show only the shared bar (`public/assets/aim-demo-bar.js`): AIM logo (homepage) ·
  "← Back to [service]" · "All services" (/services/) · "Book a call" (/book-appointment/), same tab.
  Pharmaceutical goes back to /services/smart-apps/#demo; Supplier Risk, Sales Lead Scoring and
  Property Investment to /services/data-analytics/#demo. The "Other demos" menu is gone.
- On phones the bar takes two rows (logo and Back, then All services and Book a call); the script
  measures it and pads the page to match.
- The 3 dashboard apps no longer have their own second bar; under the shared bar they keep a slim
  strip with the "Interactive demo · sample data" label and the 24-hour notice.

## One demo card layout on every service page (2026-10-31)
- Every hands-on demo on a service page uses the Data & Dashboards card: text on the left, video
  on the right, stacked on phones (title, bold line, button, video, summary).
- The Try button sits straight under the bold one-line description, so it is in view as soon as
  "Try the live demo ↓" scrolls to #demo (checked at 390, 1024, 1280, 1366 and 1440px).
- Built-in tools (Keyword Generator, Opportunity Score, Skills Taster) say "Start the demo ↓" and
  jump to the tool under the card (#demo-tool). Course Design & Build now carries the Skills Taster too.
- Video-only pages (Business Process Automation, Video Production; AI Voice Agents until 2026-11-01) keep
  "Watch the demo ↓" / "Watch our showreel ↓".
- The 3 dashboard apps show the 24-hour message once, in the strip under the demo bar.

## AI receptionist demo call (2026-11-01)
- AI Voice Agents has a hands-on demo in the standard card: bold line, then "Try it now: get a call
  from our AI receptionist", with the explainer video beside it. The hero says "Try the live demo ↓".
- The button opens a centred pop-up (native <dialog>): first name, UK mobile, the tick box "I agree
  to receive one demo call from Aim Smart Solutions' AI receptionist" (wording changed 2026-11-02), Turnstile and "Call me now". On success:
  "Your phone will ring in a few seconds."
- Supabase function `demo-call` places the call through Vapi with the private key server-side. It
  needs Turnstile (no secret = no calls) and uses the existing phone number (VAPI_PHONE_NUMBER_ID).
- Assistant: "AIM Demo Receptionist" (4d2334d1…), a copy of the call-back assistant (same voice,
  model and transcriber) with a receptionist prompt built from the live site and recording off.
  Each call overrides: opening line "Hi [name], this is Aim Smart Solutions' AI receptionist,
  calling for your demo. How can I help?", max 180 seconds, recording off, and a wrap-up line at 160 s.
  The name is cut to letters, spaces, hyphens and apostrophes (30 characters).
- Limits: one demo call per number in any 24 hours, 3 per IP per UTC day, 10 a UTC day site-wide
  (table demo_call_log and function demo_call_claim, kept apart from the call-back's call_log).
  Numbers are stored only as salted hashes and deleted after 7 days.
- The earlier in-browser version (Vapi Web SDK and a public key) was dropped before merge; no Vapi
  key of any kind is in the site.
- The call-back assistant's knowledge was updated to the same site facts (v5); its role, call flow,
  opening line and settings were left as they were. Backups are kept outside the repo.

## Spoken business name (2026-11-01)
- Both Vapi assistants and the demo-call lines write the name as "Aim Smart Solutions", never "AIM",
  so the voice says the word "aim" instead of spelling A-I-M. Both prompts carry the rule: always
  the full name, pronounced like "aim", never spelt out or shortened to "Aim". The Azure voice has
  no pronunciation dictionary in Vapi (that is ElevenLabs, Cartesia and Vapi voices only).
  Written site text still uses "AIM".

## Design audit batch 1: template tells and forms (2026-11-02)
- Headings carry no accented phrase (no `<em>` in blue italic). Buttons and links have no trailing
  "→"; the only arrows left are "← Back to Contact", the "Next service →" pager and quote form step,
  the ↓/↑ demo jump buttons and the ↗ new-tab mark (link rules).
- No forced capitals: eyebrow labels, form labels, footer and menu pillar headings, badges and
  legends show their text as written, in sentence case for labels. Labels that only repeated
  their heading or the breadcrumb were removed (page labels on About, Contact, Services, the three
  contact forms and Privacy; "What AIM helps with", "The cost of waiting", "The offer", "One useful
  conversation", "How it helps", "Use cases", "Try it"/"Watch it", "Contact details",
  "Location", "The founder"). Kept: "Business benefits", "What's included", "How we work",
  "Before you book", "What happens next", "Error 404".
- Numbers only on real sequences: the pillar cards (home, /services/, pillar pages) and the
  cost-of-waiting list lost their 01–04; the About "How we work" steps, the enquiry "What happens
  next" steps and the quote form's 01/02 steps keep theirs.
- Forms use `noValidate` and their own messages (`lib/form-errors.ts`, `FieldError`): one plain
  message under each field that needs fixing, focus moves to the first one. Email: "Enter an email
  address like name@business.co.uk." Mobile: "Enter a UK mobile number beginning 07 or +44 7."
  Optional fields say "(optional)"; the enquiry form says "All fields are required."
- Booking: the button is always active; without a time it says "Choose one of the available times
  above." Six grey placeholder slots show while times load.
- Quote: "Send my quote request" is always shown under the details panel; it lists what is missing
  (a service, the details for a service, or contact fields) instead of staying hidden or disabled.
- `prefers-reduced-motion: reduce` turns off smooth scrolling, transitions and animations.

## IBM Plex and the voice-demo home hero (2026-11-02)
- Typeface: IBM Plex Serif for headings, IBM Plex Sans for everything else, loaded with `next/font`
  in `app/layout.tsx` as `--font-serif` and `--font-sans`. The files are downloaded at build time
  and served from the site, so no request goes to Google. All CSS uses the two variables; Georgia
  and Arial are gone (a test checks). Heading letter-spacing is -.02em to suit Plex. Text burned
  into video cover images is unchanged.
- Home hero replaces the text-only hero (and the "Smart AI solutions…" eyebrow): headline "Smart AI
  solutions that help businesses grow", sub-line "AI that grows your business. Built for you.
  Taught to you.", the four-pains paragraph, then "Rather talk it through with a person?" with the
  booking button and the three ticks. Beside it (below the intro on mobile, before booking) the
  line "Try it now: our AI receptionist calls you in seconds." and a navy "Incoming call" panel
  with the Live badge and the AI receptionist demo form open on the page.
- The panel uses `DemoCall` with `variant="inline"`: same fields, consent, Turnstile, limits and
  `demo-call` function as the AI Voice Agents pop-up. The site-wide limit (10 demo calls a day)
  now covers both places.
- "Watch our demos" is no longer in the home hero; the Services menu and pillar cards lead there.
- Demo-call tick box (both places) and the consent text the `demo-call` function logs now read
  "I agree to receive one demo call from Aim Smart Solutions' AI receptionist" (demo-call v3).

## Legal pages: privacy policy v2 and terms (2026-12-10)
- Approved by Alaa on 9–10 Dec 2026. Business: Alaa Mostafa, sole trader trading as AIM Smart
  Solutions, not VAT registered, business customers only.
- Privacy policy: "Draft for owner review" removed; title "AIM Smart Solutions Privacy Policy".
  ICO number and postal address read "to be provided" until Alaa sends them. Enquiries kept 12
  months after last contact. New section 10: data protection complaints process (required since
  19 June 2026). The Hermes OVH Google sign-in section moved to section 11 and now uses
  enquiry@aimsmartsolutions.tech instead of a personal address.
- New `/terms/` page (in the sitemap and the footer): Stripe payment links paid upfront; invoices
  due in 14 days; projects 50% upfront and 50% within 15 days; up to 30 days only as a written
  exception; late payment under the 1998 Act; 48 hours' notice to move a session; strict refunds;
  liability capped at 12 months' fees; 30 days' notice to end a retainer; handover at the hourly
  rate; anonymised descriptions of client work only with permission.
- Footer: "Terms and conditions" link, and the copyright line names Alaa Mostafa, sole trader.
- When the ICO number and address arrive, add them to privacy section 1, terms section 1 and the
  footer. Add Stripe to the processors table once payments go live.

## SEO stage 1: indexing, ChatGPT search and new wording (2026-12-15)
- Confirmed by Alaa on 15 Dec 2026. Audit before the change: `docs/seo/stage1-audit.md`.
- **Noindex:** the homepage and AI Voice Agents page never carried noindex (checked in the live
  HTML, headers and git history), so there was nothing to remove. Only `/live-demos/` (a redirect)
  and the 404 page are noindex; a test now fails if any other page gets it.
- **robots.txt:** OAI-SearchBot (ChatGPT search) is named and allowed. GPTBot is undecided and is
  not mentioned, so it follows the `*` rule exactly as before. A test checks both.
- **Main call to action** is now "Book a free customer growth call" (`BOOKING_CTA`); replaces
  "Book a Free AI Opportunity Call" everywhere in site text. The booking button reads "Book my free
  customer growth call". Wording burned into videos, video covers and `og-v3.png`, and the Vapi
  assistants' knowledge, still say "AI Opportunity Call" until they are remade.
- **Homepage headline** "Win more customers"; sub-line "Smart AI solutions for solo traders and
  small businesses. Built for you. Taught to you."; the paragraph under it reuses the pillar
  promises. This replaces the hero wording in the 2026-11-02 entry.
- **Titles and descriptions** use the words owners search with ("AI receptionist", "for small
  businesses"), at most 160 characters. Services and pillars have a `seoTitle` (and pillars a
  `seoDescription`) for search results only, so page headings did not change during Google's
  December 2026 core update.
- **Homepage structured data:** `ProfessionalService` JSON-LD with only facts the site already
  states (name, URL, email, founder, Bolton, social profiles).
- **No Google Analytics:** the privacy policy says the site uses no analytics cookies, so adding
  it is a privacy and cookie-consent change and waits for the parked legal work.

## Stage 2: the four-step customer journey (2026-12-15)
- Confirmed by Alaa on 15 Dec 2026: pitch "Win more customers", thread "AI finds the
  opportunities. You build the relationships." on every page (site footer and journey pages),
  four-step visitor journey, supervised pilot with founding clients. Defaults from the plan, each
  changeable in one place, `lib/journey.ts`.
- **Steps and URLs:** 1 Get found (`/journey/get-found/`), 2 Never miss an enquiry
  (`/journey/never-miss-an-enquiry/`), 3 Follow up and win (`/journey/follow-up-and-win/`),
  4 Keep and grow (`/journey/keep-and-grow/`). Step 4 is shown as "Concept, in development".
- **Homepage:** a four-step strip under the hero; the rest of the page is unchanged.
- **Step pages:** "What AI does", "What you do", "See it working", a "We teach you to run it"
  panel linking to Train Your Team, a "See what works" strip of the three dashboard demos, the
  booking call to action, and links to the services behind the step.
- **Badges on "See it working"** (DemoBadge): "Working demo" (works today), "Concept with sample
  data" (runs on fictional data: the dashboards), "In development" (nothing to try yet). Demo
  cards elsewhere keep "Live" / "Illustrative data".
- **Re-linking:** service and pillar pages show which journey step they belong to. No URL changed
  and no existing wording was rewritten (Google's December 2026 core update).
- Journey pages are in the sitemap; tests cover the strip, the three blocks, the badges and the
  thread.
## Stage 3: Prospect Finder, hidden (2026-12-15)
- Confirmed by Alaa on 15 Dec 2026: built as pages inside this website, not Lovable, with a fixed
  pipeline controlled from our side. Firecrawl only gathers data, from the back end only; a
  separate, cheaper model scores and filters. Details: `docs/prospect-finder.md`.
- **Hidden:** not in the navigation or sitemap, not linked anywhere, `noindex, nofollow`, and
  behind `NEXT_PUBLIC_PROSPECT_FINDER` (off unless `on`). Off means the route is not built at all.
  Noindex is allowed only on `/live-demos/`, the 404 and `/prospect-finder/`.
- **Guardrails in code:** businesses only, published contacts only, sole traders flagged,
  personal details dropped, no LinkedIn, no AI cold-calling, never sends messages, one run per
  visitor per day, a source link on every fact.
- **Not decided, so settings or interfaces:** demo region (`PROSPECT_FINDER_REGION`), scoring
  model, Supabase plan, Firecrawl plan, client sign-in. Only sample providers exist; no live
  Firecrawl or model call is made.
- **Back end written, not applied:** migration `20261215120000_prospect_finder.sql` and edge
  functions `prospect-finder-run` and `prospect-finder-review`, for the London project.

## Prospect Finder scoring: Gemini Decision 1 via OpenRouter (2026-12-16)
- Decided by Alaa on 16 Dec 2026: Firecrawl gathers the data; Gemini Decision 1 scores and
  filters it, called through OpenRouter's Decisions endpoint (`POST /api/v1/decisions`).
- `OpenRouterDecisionsScorer` sits behind the existing `Scorer` interface; the sample scorer stays
  the default. The model id is one setting in `settings.ts` (`google/gemini-decision-1`);
  `google/gemini-decision-2` is switchable but not chosen.
- The brief becomes typed questions per business (yes/no and score). A "no", a refusal or a
  missing answer on "is a business" or "in the area" drops the business. Existing guardrails run
  before scoring, so only sourced, non-personal, non-LinkedIn facts are sent.
- The key is a Supabase secret (`OPENROUTER_API_KEY`) read only by `prospect-finder-run`; never in
  the repo, browser code or logs. Nothing calls OpenRouter until Alaa sets the key and
  `PROSPECT_FINDER_SCORER=openrouter`. Tests use mocked responses only.

## The journey is the spine of the site (2026-12-16)
- Decided by Alaa on 16 Dec 2026. Each everyday pain opens the step that fixes it; the services
  are the fix under each step; training runs underneath all four. One source of truth:
  `lib/journey.ts` (step -> pain -> services, `TRAINING`, `PAIN_PAGES`).
  1 Get found: AI Sales & Marketing, Video Production. 2 Never miss an enquiry: AI Voice Agents,
  Business Process Automation. 3 Follow up and win: Business Process Automation, AI Smart Apps,
  Data & Dashboards. 4 Keep and grow (concept, in development): Data & Dashboards, AI Consultancy.
- **Homepage:** headline "Your four-step journey to win more customers"; the receptionist demo is
  "Try step 2 now". A journey map (drawn road, four stops, start "Where you are now: losing
  customers", finish "More customers, coming back", training band) replaces both the four-step
  strip and the four-pains section. Closing call to action "Find where your journey is losing
  customers". The road is decorative SVG over a real ordered list; it draws in once on scroll
  and is static with reduced motion or without JavaScript.
- **Menu:** "Services ▾" is now "Your journey ▾": the four steps with their services, training,
  All services and the four pain pages. Footer matches.
- **Journey bar** on step pages (current step), service pages ("Part of step N", next step) and
  pain pages (Win More Customers 1–2, Save Time 2–3, Decide Better 3–4, Train Your Team all).
- **Pain pages** keep their URLs, titles, descriptions and canonicals; only their body text now
  explains where they sit in the journey.
- **Step pages** open with the pain quote, show only their own demos (Sales Lead Scoring on step 3
  only); Supplier Risk and Property Investment stay on Data & Dashboards and Decide Better.

## Fonts kept in the site (2026-12-16)
- IBM Plex is now loaded with `next/font/local` from `app/fonts/` (Latin subset, Sans 400–700,
  Serif 400–600, from Fontsource 5.3.1, OFL 1.1 licence in `app/fonts/OFL.txt`), not
  `next/font/google`. Reason: on 16 Dec 2026 the GitHub Pages build failed twice fetching the
  fonts from Google ("next/font/google queries have exactly one entry"), so the build no longer
  depends on Google. Same typeface, weights and CSS variables; visitors still never contact Google.

## Prospect Finder data: Firecrawl Alexandria first, and a business-type choice (2026-12-16)
- Alaa's rule: Firecrawl Alexandria is the main data source, and open-web search comes second.
  Live search uses Alexandria Maps (`firecrawl-maps` `businesses/search`), then Companies House
  (`companies/advanced_search`), then the business's own website. The plain web search is no
  longer used.
- The brief asks for the business type: Solo traders, Micro businesses, Small businesses or Any
  (the default). The sole-trader label follows that choice and never switches on by default.
  "Not on Companies House" is a label, never a fact.
- Spend limits are secrets: `PROSPECT_FINDER_MAPS_PAGES` (3), `PROSPECT_FINDER_CH_CHECKS` (10),
  `PROSPECT_FINDER_SITE_READS` (10). Details: `docs/prospect-finder.md`.
