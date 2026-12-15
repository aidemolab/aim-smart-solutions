# Stage 1: measurement baseline and Google Business Profile draft (15 December 2026)

Nothing here has been set up or published. Every step that needs a login is Alaa's.

## 1. Baseline recorded today (before this pull request goes live)

| Check | Result on 15 Dec 2026 |
|---|---|
| Pages in the sitemap | 22, all 200, all with a self-referencing canonical |
| Noindex on real pages | None (only `/live-demos/` redirect and the 404, on purpose) |
| robots.txt | Allows every crawler; sitemap linked; OAI-SearchBot not named yet |
| A public web search limited to the domain | Only 2 pages surfaced (home, AI Smart Apps), and the snippets still carry old wording ("practical", "AI Opportunity Call"). Rough signal only: Search Console is the real source. |
| Analytics on the site | None |
| Search Console verification tag in the code | None (may already be verified by DNS: check) |

Google's December 2026 core update is rolling out, so expect rankings to move for reasons that
have nothing to do with this change. Compare like for like: the 28 days before go-live against
28 days after the update has finished.

## 2. Google Search Console: what Alaa needs to do (his Google login)

1. Go to search.google.com/search-console with the Google account that should own the site.
2. If a property for `aimsmartsolutions.tech` already exists, skip to step 4.
3. Add a **Domain** property `aimsmartsolutions.tech`. Google gives a TXT record to add at the
   DNS provider. Add that one TXT record only. Do not change or remove any MX, SPF, DKIM, DMARC
   or autodiscover record. (If DNS access is awkward, add a **URL prefix** property
   `https://aimsmartsolutions.tech/` instead, choose "HTML tag", and send me only the
   `content="…"` value: it is public, not a secret, and I will add it to the site in a small PR.)
4. Sitemaps → submit `https://aimsmartsolutions.tech/sitemap.xml`.
5. URL Inspection → test `https://aimsmartsolutions.tech/` and
   `https://aimsmartsolutions.tech/services/ai-voice-agents/`. Both should say "URL is
   available to Google" / indexing allowed. Then press "Request indexing" for each (after this PR
   is live).
6. Record the baseline: Performance → Search results → last 3 months → export (clicks,
   impressions, queries, pages). Indexing → Pages → screenshot the indexed / not indexed counts.
   Save both with today's date.
7. Optional, same login: Bing Webmaster Tools → "Import from Google Search Console". ChatGPT
   search draws partly on Bing's index, so this helps the ChatGPT goal for free.

## 3. Google Analytics: not added, and why

The privacy policy (section 8) says the site uses no analytics cookies. Google Analytics sets
cookies, so it needs a cookie banner and a privacy policy change first. Legal and data
protection work is parked, so Analytics waits. Until then Search Console gives searches,
clicks and pages without cookies. When the legal work restarts, options for Alaa to choose
between: GA4 with a consent banner, or a cookieless tool (for example Cloudflare Web Analytics,
free) that may need only a one-line privacy policy update. Either needs Alaa's account.

## 4. Google Business Profile: draft for Alaa to review (do not publish yet)

Created at business.google.com with Alaa's Google login; Google will ask him to verify
(usually a short video of the business or a postcard). Everything below uses only facts the
site already states. Gaps are marked **Alaa to confirm**.

- **Business name:** AIM Smart Solutions (exactly this; Google suspends profiles that add
  keywords to the name)
- **Business type:** service-area business, no shop front. **Hide the address** (the
  privacy policy still shows the postal address as "to be provided").
- **Primary category (choose one), Alaa to confirm:** "Business management consultant" is the
  closest match to "win more customers"; alternatives "Computer consultant" or "Software
  company".
- **Additional categories (optional):** "Software company", "Educational consultant",
  "Video production service", "Marketing consultant".
- **Service area:** Bolton; Greater Manchester; **Alaa to confirm** whether to add more
  (Lancashire, Manchester, or the UK for remote work).
- **Phone:** **Alaa to confirm** (the site shows no phone number; leave blank if none).
- **Website:** https://aimsmartsolutions.tech/
- **Appointment link:** https://aimsmartsolutions.tech/book-appointment/
- **Hours:** **Alaa to confirm** (or "by appointment").
- **Opening date:** **Alaa to confirm**.
- **Description** (max 750 characters, no links, no claims; 638 characters):

  > AIM Smart Solutions helps solo traders and small businesses win more customers with AI.
  > We build AI around your business and teach you and your team to use it. Our services cover
  > four everyday needs: winning more customers (an AI receptionist that answers calls when you
  > cannot, AI-assisted marketing, and promo and explainer videos), saving time (automating
  > quotes, bookings, reminders and routine admin, and custom AI apps), deciding better
  > (dashboards, reporting and AI consultancy) and training your team (hands-on AI and data
  > training and course design). Founded by Alaa Mostafa and based in Bolton. Book a free
  > customer growth call.

- **Services** (Google lets each have a short description; reuse the site's service lines):
  AI receptionist and voice agents · AI marketing · Video production · Business process
  automation · Custom AI apps · Dashboards and reporting · AI and data training · Course design
  and build · AI consultancy.
- **Photos:** logo (`public/aim-logo.webp`, export as PNG), founder photo
  (`public/alaa-mostafa.webp`), cover image (`public/og-v3.png`). Alaa to add any real photos
  of himself at work; no stock photos.
- **Social profiles:** LinkedIn https://www.linkedin.com/company/aimsmartsolutionsuk/ and
  Facebook https://www.facebook.com/aimsmartsolutions.tech
- **Reviews:** none yet. Ask real clients only after real work; never offer anything for a
  review, and never add review text to the website (honesty rules).

When the profile is live, the website and the profile must use the same name, area and
contact details.
