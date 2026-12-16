// Quality checks on the static export in out/ (run after `npm run build`):
// titles, descriptions, sharing image, links, sitemap, 404, call to action,
// demo badges and the honesty rules in CLAUDE.md.
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const out = fileURLToPath(new URL("../out/", import.meta.url));
const base = process.env.PAGES_PREVIEW === "true" ? "/aim-smart-solutions" : "";

const routes = [
  "", "services", "services/smart-apps", "services/ai-voice-agents",
  "services/business-automation", "services/data-analytics", "services/sales-marketing",
  "services/training", "services/ai-consultancy",
  "services/video-production", "services/course-design",
  "services/win-more-customers", "services/save-time", "services/decide-better", "services/train-your-team", "live-demos", "about", "contact",
  "book-appointment", "business-enquiry", "instant-quote", "privacy", "terms",
  "journey/get-found", "journey/never-miss-an-enquiry", "journey/follow-up-and-win", "journey/keep-and-grow",
];

const label = (route) => route || "/";
const page = (route) => readFileSync(join(out, route, "index.html"), "utf8");
const all = (html, re) => [...html.matchAll(re)].map((m) => m[1].replace(/&amp;/g, "&"));

test("every page has a unique title and meta description", () => {
  const titles = new Map();
  const descriptions = new Map();
  for (const route of routes) {
    const html = page(route);
    const title = html.match(/<title>([^<]+)<\/title>/)?.[1];
    const description = html.match(/<meta name="description" content="([^"]+)"/)?.[1];
    assert.ok(title, `${label(route)} has no title`);
    assert.ok(description && description.length >= 50, `${label(route)} has no useful meta description`);
    assert.ok(!titles.has(title), `${label(route)} repeats the title of ${titles.get(title)}`);
    assert.ok(!descriptions.has(description), `${label(route)} repeats the description of ${descriptions.get(description)}`);
    titles.set(title, label(route));
    descriptions.set(description, label(route));
  }
});

test("every page has an Open Graph image and a canonical URL", () => {
  for (const route of routes) {
    const html = page(route);
    assert.match(html, /<meta property="og:image" content="https:\/\/aimsmartsolutions\.tech\/og-v3.png"/, `${label(route)} has no og:image`);
    assert.match(html, /<link rel="canonical" href="https:\/\/aimsmartsolutions\.tech\//, `${label(route)} has no canonical URL`);
  }
  assert.ok(existsSync(join(out, "og-v3.png")), "og-v3.png is missing");
  assert.ok(existsSync(join(out, "og-v2.png")), "og-v2.png must stay so old shared links still work");
});

const hasId = (html, id) => html.includes(`id="${id}"`);

test("internal links and images all point at files that exist", () => {
  const missing = [];
  for (const route of [...routes, "404"]) {
    const html = route === "404" ? readFileSync(join(out, "404.html"), "utf8") : page(route);
    const targets = [...all(html, /<a [^>]*href="([^"]+)"/g), ...all(html, /<img [^>]*src="([^"]+)"/g)];
    for (const target of targets) {
      // Same-page anchors must exist on this page.
      if (target.startsWith("#")) {
        if (target.length > 1 && !hasId(html, target.slice(1))) missing.push(`${label(route)} -> ${target} (no such anchor)`);
        continue;
      }
      if (!target.startsWith("/") || target.startsWith("//")) continue;
      let path = target.split(/[?#]/)[0];
      if (base && path.startsWith(base)) path = path.slice(base.length) || "/";
      const file = path.endsWith("/") ? join(out, path, "index.html") : join(out, path);
      if (!existsSync(file)) { missing.push(`${label(route)} -> ${target}`); continue; }
      // Links to an anchor on another page must land on an element with that id.
      const hash = target.split("#")[1];
      if (hash && !hasId(readFileSync(file, "utf8"), hash)) missing.push(`${label(route)} -> ${target} (no such anchor)`);
    }
  }
  assert.deepEqual(missing, [], `broken internal links or images:\n${missing.join("\n")}`);
});

test("every service is linked from its pillar page and the Services menu", () => {
  const pillarIds = ["win-more-customers", "save-time", "decide-better", "train-your-team"];
  const serviceRoutes = routes.filter((route) => route.startsWith("services/") && !pillarIds.includes(route.slice(9)));
  const menu = page("").match(/<div class="services-menu">([^]*?)<\/div><\/div>/)?.[1] ?? "";
  for (const route of serviceRoutes) {
    const href = `href="${base}/${route}/"`;
    assert.ok(menu.includes(href), `${route} is missing from the Services menu`);
    const crumb = page(route).match(/class="breadcrumbs"[^]*?<\/nav>/)?.[0] ?? "";
    const pillar = pillarIds.find((id) => crumb.includes(`href="${base}/services/${id}/"`));
    assert.ok(pillar, `${route} breadcrumb does not link to a pillar page`);
    assert.ok(page(`services/${pillar}`).includes(`class="pillar-service-card" ${href}`) || page(`services/${pillar}`).includes(href), `${route} is not linked from /services/${pillar}/`);
    assert.match(page(route), /"@type":"BreadcrumbList"/, `${route} has no BreadcrumbList JSON-LD`);
  }
  // Contact section pages keep their URLs and show Home › Contact › page, a back link and JSON-LD.
  for (const route of ["book-appointment", "business-enquiry", "instant-quote"]) {
    const html = page(route);
    const crumb = html.match(/class="breadcrumbs"[^]*?<\/nav>/)?.[0] ?? "";
    assert.ok(crumb.includes(`href="${base}/contact/"`), `${route} breadcrumb does not go through Contact`);
    assert.match(html, /class="back-to-contact"[^>]*>[^]*?Back to Contact/, `${route} has no Back to Contact link`);
    assert.match(html, /"@type":"BreadcrumbList"[^<]*"name":"Contact"/, `${route} JSON-LD does not match the breadcrumb`);
  }
  for (const id of pillarIds) {
    assert.match(page(`services/${id}`), /"@type":"BreadcrumbList"/, `${id} has no BreadcrumbList JSON-LD`);
    assert.ok(page("").includes(`href="${base}/services/${id}/"`), `homepage does not link to ${id}`);
  }
});

test("sitemap, robots.txt and a custom 404 page exist", () => {
  const sitemap = readFileSync(join(out, "sitemap.xml"), "utf8");
  // /live-demos/ is only a redirect to /services/, so it is left out of the sitemap.
  for (const route of routes.filter((r) => r !== "live-demos")) {
    const loc = `<loc>https://aimsmartsolutions.tech/${route ? route + "/" : ""}</loc>`;
    assert.ok(sitemap.includes(loc), `sitemap is missing ${label(route)}`);
  }
  const robots = readFileSync(join(out, "robots.txt"), "utf8");
  assert.match(robots, /Sitemap: https:\/\/aimsmartsolutions\.tech\/sitemap\.xml/);
  assert.match(robots, /User-Agent: OAI-SearchBot\nAllow: \//, "robots.txt must allow OAI-SearchBot (ChatGPT search)");
  assert.doesNotMatch(robots, /Disallow/, "robots.txt must not block any part of the site");
  assert.doesNotMatch(robots, /GPTBot/, "GPTBot is undecided: robots.txt must not name it");
  assert.match(readFileSync(join(out, "404.html"), "utf8"), /could not find/);
});

// Stage 3: Prospect Finder is hidden, so its route is noindex too. Exactly these pages may carry
// noindex, checked across every HTML file in the export.
const NOINDEX_ALLOWED = ["404.html", "404/index.html", "_not-found/index.html", "live-demos/index.html", "prospect-finder/index.html"];
const PF_ON = process.env.NEXT_PUBLIC_PROSPECT_FINDER === "on";
const htmlFiles = (dir, prefix = "") => readdirSync(dir).flatMap((name) => {
  const rel = prefix ? `${prefix}/${name}` : name;
  if (name === "_next") return [];
  return statSync(join(dir, name)).isDirectory() ? htmlFiles(join(dir, name), rel) : name.endsWith(".html") ? [rel] : [];
});

test("only the redirect page, the 404 and the hidden Prospect Finder are kept out of search results", () => {
  for (const route of routes.filter((r) => r !== "live-demos")) {
    assert.doesNotMatch(page(route), /<meta name="robots" content="[^"]*noindex/, `${label(route)} is marked noindex`);
  }
  const noindex = htmlFiles(out).filter((f) => /<meta name="robots" content="[^"]*noindex/.test(readFileSync(join(out, f), "utf8")));
  for (const file of noindex) assert.ok(NOINDEX_ALLOWED.includes(file), `${file} is marked noindex but is not allowed to be`);
  if (PF_ON) assert.ok(noindex.includes("prospect-finder/index.html"), "Prospect Finder must be noindex");
});

test("Prospect Finder is hidden: off by default, noindex, not in the sitemap and not linked anywhere", () => {
  assert.doesNotMatch(readFileSync(join(out, "sitemap.xml"), "utf8"), /prospect-finder/, "Prospect Finder is in the sitemap");
  for (const route of [...routes, "404"]) {
    const other = route === "404" ? readFileSync(join(out, "404.html"), "utf8") : page(route);
    assert.doesNotMatch(other, /href="[^"]*prospect-finder|Prospect Finder/i, `${label(route)} links to or mentions Prospect Finder`);
  }
  if (PF_ON) {
    const html = page("prospect-finder");
    assert.match(html, /<meta name="robots" content="noindex, nofollow/, "Prospect Finder must be noindex, nofollow");
    assert.match(html, /<h1>Prospect Finder<\/h1>/, "with the switch on, the screens should be built");
  } else {
    assert.ok(!existsSync(join(out, "prospect-finder")), "with the switch off, /prospect-finder/ must not be built");
    // The sample data and screens must not ship in the public build at all.
    const js = htmlFiles(out).map((f) => readFileSync(join(out, f), "utf8")).join("") +
      readdirSync(join(out, "_next", "static", "chunks"), { recursive: true }).filter((f) => String(f).endsWith(".js"))
        .map((f) => readFileSync(join(out, "_next", "static", "chunks", String(f)), "utf8")).join("");
    assert.doesNotMatch(js, /Northgate Lettings|Run Prospect Finder|aim-pf-state/, "Prospect Finder code shipped while the switch is off");
  }
});

test("the homepage tells search engines who the business is", () => {
  const ld = page("").match(/<script type="application\/ld\+json">([^<]+)<\/script>/)?.[1];
  assert.ok(ld, "homepage has no JSON-LD");
  const data = JSON.parse(ld);
  assert.equal(data["@type"], "ProfessionalService");
  assert.equal(data.url, "https://aimsmartsolutions.tech/");
});

test("every page offers the one main call to action", () => {
  const cta = new RegExp(`href="${base}/book-appointment/"[^>]*>Book a free customer growth call`);
  for (const route of routes) assert.match(page(route), cta, `${label(route)} lacks the main call to action`);
});

test("honesty rules: no testimonials, client logos, savings figures or performance claims", () => {
  for (const route of routes) {
    const text = page(route).replace(/<script[\s\S]*?<\/script>/g, "").replace(/<[^>]+>/g, " ");
    assert.doesNotMatch(text, /testimonial|what our clients say|trusted by|client logos?|case stud/i, `${label(route)} looks like it has testimonials or client logos`);
    assert.doesNotMatch(text, /(sav(e|ed|ing)|cut|reduc(e|ed)|increas(e|ed)|boost(ed)?) [^.]{0,30}\d+ ?(%|per ?cent|hours|x\b)/i, `${label(route)} contains a savings or performance figure`);
    assert.doesNotMatch(text, /guaranteed (results|growth|savings)/i, `${label(route)} promises guaranteed results`);
  }
});

test("every form links to the privacy policy", () => {
  for (const route of ["business-enquiry", "instant-quote", "book-appointment", "services/sales-marketing"]) {
    assert.match(page(route), /class="privacy-note"[^]*?href="(\/aim-smart-solutions)?\/privacy\/"/, `${route} has no privacy link under its form`);
  }
  assert.doesNotMatch(page("privacy"), /Draft for owner review|Owner to add|owner to confirm/i, "privacy policy still shows draft notes");
  assert.match(page("privacy"), /Data protection complaints/, "privacy policy has no complaints process");
});

test("footer links to the privacy policy and the terms on every page", () => {
  for (const route of routes) {
    const footer = page(route).match(/<footer[^]*?<\/footer>/)?.[0] ?? "";
    assert.match(footer, /href="(\/aim-smart-solutions)?\/privacy\/"/, `${label(route)} footer has no privacy link`);
    assert.match(footer, /href="(\/aim-smart-solutions)?\/terms\/"/, `${label(route)} footer has no terms link`);
  }
});

test("\"practical\" is not used anywhere on the site", () => {
  for (const route of [...routes, "404"]) {
    const html = route === "404" ? readFileSync(join(out, "404.html"), "utf8") : page(route);
    assert.doesNotMatch(html, /practical/i, `${label(route)} still says "practical"`);
  }
});

test("/services/ shows each service's demo videos, with no try buttons or contact pages", () => {
  const html = page("services");
  const main = html.slice(html.indexOf('class="pillar-section"'), html.indexOf('class="services-cta"'));
  const cards = main.split('class="services-list-card service-video-card"').slice(1);
  assert.equal(cards.length, 9, `expected 9 service cards, found ${cards.length}`);
  // Exactly the agreed videos per service (Course Design & Build points to the Skills Taster).
  const expected = { "ai-voice-agents": ["voice-agents-v1"], "sales-marketing": ["keywords-demo-v1"], "video-production": ["showreel-v2"],
    "business-automation": ["automation-demo-v1"], "smart-apps": ["pharma-demo-v5"], "data-analytics": ["supplier-risk-v2", "sales-leads-v2", "property-v2"],
    "ai-consultancy": ["consultancy-demo-v1"], training: ["training-demo-v1"], "course-design": ["training-demo-v1"] };
  for (const [slug, videos] of Object.entries(expected)) {
    const card = main.slice(main.indexOf(`id="service-${slug}"`), main.indexOf("</article>", main.indexOf(`id="service-${slug}"`)));
    const found = [...card.matchAll(/data-video="([^"]+)"/g)].map((m) => m[1]);
    assert.deepEqual(found, videos, `/services/ ${slug} shows ${found.join(", ") || "no videos"}`);
    // The service page shows the same videos.
    const onPage = [...new Set([...page(`services/${slug}`).matchAll(/data-video="([^"]+)"/g)].map((m) => m[1]))];
    assert.deepEqual(onPage.sort(), [...videos].sort(), `/services/${slug}/ shows ${onPage.join(", ")}`);
  }
  for (const id of ["win-more-customers", "save-time", "decide-better", "train-your-team"]) assert.ok(html.includes(`id="${id}"`), `#${id} anchor missing`);
  assert.doesNotMatch(main, /class="demo-try"|class="demo-badge|Generate content|Get your score|Start the taster|Try it →/, "a try button or badge is on /services/");
  assert.doesNotMatch(main, /Enquiry journey|Instant quote request|Online booking/, "a contact page is shown as a demo");
  assert.doesNotMatch(main, /href="(\/aim-smart-solutions)?\/(business-enquiry|instant-quote|book-appointment)\/"/, "/services/ links to a contact page as a demo");
});

test("every service demo uses the same card, with the Try button under the bold line", () => {
  const hands = { "smart-apps": "external", "data-analytics": "external", "sales-marketing": "tool", "ai-consultancy": "tool", training: "tool", "course-design": "tool" };
  for (const [slug, kind] of Object.entries(hands)) {
    const html = page(`services/${slug}`);
    assert.match(html, /class="button secondary try-live-demo" href="#demo">Try the live demo/, `${slug} hero should say "Try the live demo"`);
    const demo = html.slice(html.indexOf('id="demo"'), html.indexOf("</section>", html.indexOf('id="demo"')));
    const cards = demo.split('class="demo-tile demo-tile-row"').slice(1);
    assert.ok(cards.length > 0, `${slug} has no demo card`);
    for (const card of cards) {
      // Bold line, then the button, then the video: the button is in view when the section opens.
      assert.match(card, /class="demo-pain">[^<]+<\/p><\/div><a class="demo-try"/, `${slug}: Try button is not straight under the bold line`);
      assert.ok(card.indexOf('class="demo-try"') < card.indexOf("<video"), `${slug}: video comes before the Try button`);
      assert.match(card, /<video/, `${slug}: card has no video`);
    }
    if (kind === "tool") {
      assert.match(demo, /<a class="demo-try" href="#demo-tool">Start the demo(<!-- -->)? <span aria-hidden="true">↓<\/span>/, `${slug}: no "Start the demo ↓" button`);
      assert.ok(demo.indexOf('id="demo-tool"') > demo.indexOf('class="demo-try"'), `${slug}: the tool should sit under its card`);
    }
  }
  for (const [slug, label] of [["business-automation", "Watch the demo"], ["video-production", "Watch our showreel"]]) {
    const html = page(`services/${slug}`);
    assert.match(html, new RegExp(`class="button secondary try-live-demo" href="#demo">${label}(<!-- -->)? <span aria-hidden="true">↓`), `${slug} hero should say "${label} ↓"`);
    assert.doesNotMatch(html, /Try the live demo|demo-tile-row/, `${slug} is video-only`);
  }
});

test("AI Voice Agents has the call-me receptionist demo in the same card, with its video beside it", () => {
  const html = page("services/ai-voice-agents");
  assert.match(html, /class="button secondary try-live-demo" href="#demo">Try the live demo(<!-- -->)? <span aria-hidden="true">↓/, "hero should say \"Try the live demo ↓\"");
  const demo = html.slice(html.indexOf('id="demo"'), html.indexOf("</section>", html.indexOf('id="demo"')));
  const cards = demo.split('class="demo-tile demo-tile-row"').slice(1);
  assert.equal(cards.length, 1, "expected one demo card");
  const card = cards[0];
  assert.match(card, /class="demo-badge is-live">Live</, "voice demo needs the Live badge");
  assert.match(card, /class="demo-pain">[^<]+<\/p><\/div><div class="demo-call"><button type="button" class="demo-try"[^>]*>Try it now: get a call from our AI receptionist<\/button>/, "the call button is not straight under the bold line");
  assert.ok(card.indexOf("Try it now") < card.indexOf("<video"), "video comes before the button");
  assert.match(card, /data-video="voice-agents-v1"/, "the explainer video should sit in the card");
  // The pop-up: first name, UK mobile, consent tick box, honeypot and "Call me now".
  const dialog = card.slice(card.indexOf("<dialog"), card.indexOf("</dialog>"));
  assert.match(dialog, /name="name"/, "no first name field");
  assert.match(dialog, /type="tel"[^>]*name="mobile"/, "no mobile field");
  assert.match(dialog, /type="checkbox"[^>]*\/?> ?(<!-- -->)?I agree to receive one demo call from Aim Smart Solutions(&#x27;|') AI receptionist/, "consent wording missing");
  assert.match(dialog, /Call me now/, "no Call me now button");
  // The browser-talk demo is gone: no Vapi SDK, key or private key name in any page.
  for (const route of routes) assert.doesNotMatch(page(route), /VAPI_API_KEY|vapi-ai\/web|Start talking/i, `${label(route)} still has browser-talk code`);
});

test("the demo call consent wording matches the demo-call function", () => {
  const fn = readFileSync(fileURLToPath(new URL("../supabase/functions/demo-call/index.ts", import.meta.url)), "utf8");
  const site = readFileSync(fileURLToPath(new URL("../lib/demos.ts", import.meta.url)), "utf8");
  const wording = site.match(/DEMO_CALL_CONSENT = "([^"]+)"/)[1];
  assert.ok(fn.includes(`"${wording}"`), "consent wording differs between site and function");
  for (const [limit, value] of [["callsPerIp", 3], ["callsTotal", 10], ]) assert.match(fn, new RegExp(`${limit}: ${value}`), `${limit} should be ${value}`);
  assert.match(fn, /MAX_CALL_SECONDS = 180/);
  assert.match(fn, /recordingEnabled: false/);
});

test("/live-demos/ only redirects to /services/, and nothing links to it", () => {
  const html = page("live-demos");
  assert.match(html, /http-equiv="refresh" content="0; url=(\/aim-smart-solutions)?\/services\/"/, "no meta refresh to /services/");
  assert.match(html, /<meta name="robots" content="noindex, follow"/, "redirect page should not be indexed");
  for (const route of [...routes.filter((r) => r !== "live-demos"), "404"]) {
    const other = route === "404" ? readFileSync(join(out, "404.html"), "utf8") : page(route);
    assert.doesNotMatch(other, /href="(\/aim-smart-solutions)?\/live-demos\//, `${label(route)} still links to /live-demos/`);
  }
  assert.doesNotMatch(readFileSync(join(out, "sitemap.xml"), "utf8"), /live-demos/, "sitemap still lists /live-demos/");
});

test("the shared demo bar: logo, Back to the service's demo section, All services, Book a call, all same tab", () => {
  const bar = readFileSync(join(out, "assets", "aim-demo-bar.js"), "utf8");
  assert.doesNotMatch(bar, /live-demos/, "aim-demo-bar.js still links to /live-demos/");
  assert.doesNotMatch(bar, /Other demos|menu-btn|This service/, "aim-demo-bar.js still has the Other demos menu");
  assert.doesNotMatch(bar, /target=|_blank/, "a demo bar link opens a new tab");
  assert.match(bar, /"Back to " \+ current\.service/, "no 'Back to [service]' link");
  assert.match(bar, /var ALL_SERVICES = SITE \+ "\/services\/";[\s\S]*class="all" href="' \+ ALL_SERVICES \+ '">All services</, "no All services link to /services/");
  assert.match(bar, /var BOOK = SITE \+ "\/book-appointment\/";[\s\S]*class="book" href="' \+ BOOK \+ '">Book a call</, "no Book a call link to /book-appointment/");
  assert.match(bar, /class="logo" href="' \+ SITE \+ '\/"/, "logo does not link to the homepage");
  for (const app of ["aim-sales-lead-scoring-demo", "aim-property-investment-demo", "aim-supplier-risk-demo"]) {
    assert.ok(new RegExp(`id: "${app}", service: "Data & Dashboards", serviceUrl: SITE [+] "/services/data-analytics/#demo"`).test(bar), `${app} should go back to Data & Dashboards #demo`);
  }
  assert.match(bar, /id: "aim-pharmaceutical-ai-demo", service: "AI Smart Apps", serviceUrl: SITE \+ "\/services\/smart-apps\/#demo"/, "pharma app should go back to AI Smart Apps #demo");
  for (const slug of ["smart-apps", "data-analytics"]) assert.match(page(`services/${slug}`), /id="demo"/, `/services/${slug}/ has no #demo section`);
});

test("link rules: other websites and form links open in a new tab with a label; other links to our pages, demo apps, mailto and tel do not", () => {
  const ours = /^(\/|#|https:\/\/aimsmartsolutions\.tech|https:\/\/aidemolab\.github\.io\/)/;
  for (const route of [...routes, "404"]) {
    const html = route === "404" ? readFileSync(join(out, "404.html"), "utf8") : page(route);
    const forms = [...html.matchAll(/<form[\s>][\s\S]*?<\/form>/g)].map((m) => [m.index, m.index + m[0].length]);
    for (const m of html.matchAll(/(<a\s[^>]*>)([\s\S]*?)<\/a>/g)) {
      const [, tag, body] = m;
      const href = tag.match(/href="([^"]*)"/)?.[1] ?? "";
      const where = `${label(route)}: ${href}`;
      // Exception: links inside a form, or directly under one (class "form-link"), open in a new tab.
      const formLink = /class="[^"]*\bform-link\b/.test(tag) || forms.some(([a, b]) => m.index > a && m.index < b);
      if (/^(mailto|tel):/.test(href)) {
        assert.ok(!/target=/.test(tag), `${where} should have no target`);
      } else if (ours.test(href) && !formLink) {
        assert.ok(!/target=/.test(tag), `${where} should open in the same tab`);
      } else {
        assert.match(tag, /target="_blank"/, `${where} should open in a new tab`);
        assert.match(tag, /rel="noopener noreferrer"/, `${where} needs rel="noopener noreferrer"`);
        // Footer social icons are icon-only, so they carry an accessible label instead of the ↗.
        if (!/class="footer-social-link"/.test(tag)) assert.match(body, /↗/, `${where} needs the ↗ icon`);
        assert.match(body, /\(opens in a new tab\)/, `${where} needs "(opens in a new tab)"`);
      }
    }
  }
});

test("privacy links under forms open in a new tab", () => {
  for (const route of ["book-appointment", "business-enquiry", "instant-quote", "services/sales-marketing"]) {
    const note = page(route).match(/<p class="privacy-note">[\s\S]*?<\/p>/)?.[0];
    assert.ok(note, `${route} has no privacy note`);
    assert.match(note, /class="external-link form-link" target="_blank"|target="_blank"[^>]*form-link/, `${route}: the privacy link should open in a new tab`);
  }
});

test("the footer links to AIM on LinkedIn and Facebook, in a new tab, on every page", () => {
  const social = [
    ["https://www.linkedin.com/company/aimsmartsolutionsuk/", "AIM Smart Solutions on LinkedIn"],
    ["https://www.facebook.com/aimsmartsolutions.tech", "AIM Smart Solutions on Facebook"],
  ];
  for (const route of routes) {
    const footer = page(route).match(/<footer[\s\S]*?<\/footer>/)?.[0] ?? "";
    for (const [href, name] of social) {
      const at = footer.indexOf(`href="${href}"`);
      const link = at < 0 ? undefined : footer.slice(footer.lastIndexOf("<a", at), footer.indexOf("</a>", at) + 4);
      assert.ok(link, `${label(route)}: footer has no link to ${href}`);
      assert.match(link, /target="_blank"/, `${label(route)}: ${name} should open in a new tab`);
      assert.match(link, /rel="noopener noreferrer"/, `${label(route)}: ${name} needs rel="noopener noreferrer"`);
      assert.ok(link.includes(`${name} (opens in a new tab)`), `${label(route)}: ${name} needs its label and "(opens in a new tab)"`);
      assert.match(link, /<svg[^>]*aria-hidden="true"/, `${label(route)}: ${name} needs its icon`);
    }
  }
});

// Design audit 2026-11-02: no accented phrase in headings, no forced capitals, plain buttons.
test("headings have no accented phrase and buttons have no trailing arrow", () => {
  for (const route of routes) {
    const main = page(route).match(/<main[\s\S]*?<\/main>/)?.[0] ?? "";
    for (const heading of main.match(/<h[12][^>]*>[\s\S]*?<\/h[12]>/g) ?? []) {
      assert.doesNotMatch(heading, /<em>/, `${label(route)}: a heading has an <em> accent: ${heading}`);
    }
    assert.doesNotMatch(main, /<span aria-hidden="true">→<\/span>/, `${label(route)}: a link or button ends with →`);
  }
  const css = ["globals.css", "site.css"].map((f) => readFileSync(fileURLToPath(new URL(`../app/${f}`, import.meta.url)), "utf8")).join("");
  assert.match(css, /prefers-reduced-motion:\s*reduce/, "no reduced-motion rule");
});

test("contact forms check fields themselves and show a message under each field", () => {
  for (const route of ["business-enquiry", "book-appointment", "instant-quote"]) {
    const html = page(route);
    assert.match(html, /<form[^>]*noValidate|<form[^>]*novalidate/, `${route}: form should use its own field messages (noValidate)`);
    assert.doesNotMatch(html, /type="submit"[^>]*disabled=""/, `${route}: the send button should not start disabled`);
  }
});

// Design audit #1 and #3 (2026-11-02): the home hero leads with the promise and the live AI
// receptionist demo, and the site uses self-hosted IBM Plex.
test("home hero: main promise, sub-line, and the live call demo with its Live badge", () => {
  const html = page("");
  const hero = html.slice(html.indexOf('class="funnel-hero voice-hero"'), html.indexOf("</section>", html.indexOf('class="funnel-hero voice-hero"')));
  assert.match(hero, /<h1[^>]*>Win more customers<\/h1>/, "hero headline");
  assert.match(hero, /Smart AI solutions for solo traders and small businesses\. Built for you\. Taught to you\./, "hero sub-line");
  assert.match(hero, /Try it now: our AI receptionist calls you in seconds\./, "line above the call panel");
  assert.match(hero, /class="demo-badge is-live">Live</, "the call demo needs its Live badge");
  assert.match(hero, /name="mobile"/, "no mobile field in the hero demo");
  assert.match(hero, /I agree to receive one demo call from Aim Smart Solutions(&#x27;|') AI receptionist/, "consent wording missing");
  assert.match(hero, /class="hero-actions"[\s\S]*?href="\/book-appointment\/"/, "the hero keeps its booking button (the header button fades against it)");
});

// Stage 2 (confirmed by Alaa, 15 Dec 2026): the four-step customer journey.
const steps = [["get-found", "Get found"], ["never-miss-an-enquiry", "Never miss an enquiry"], ["follow-up-and-win", "Follow up and win"], ["keep-and-grow", "Keep and grow"]];

test("homepage shows the four journey steps under the hero, linking to each step page", () => {
  const html = page("");
  const strip = html.slice(html.indexOf('class="growth-steps"'), html.indexOf("</ol>", html.indexOf('class="growth-steps"')));
  assert.ok(html.indexOf('class="growth-steps"') > html.indexOf('class="funnel-hero voice-hero"'), "the journey strip should sit under the hero");
  assert.ok(html.indexOf('class="growth-steps"') < html.indexOf('id="pillars-title"'), "the journey strip should come before the pillars");
  steps.forEach(([slug, name], i) => {
    assert.ok(strip.includes(`href="${base}/journey/${slug}/"`), `strip does not link to ${slug}`);
    assert.match(strip, new RegExp(`Step (<!-- -->)?${i + 1}(<!-- -->)?: </span>${name}`), `strip is missing step ${i + 1}: ${name}`);
  });
  assert.match(strip, /class="growth-step-stage">Concept, in development</, "step 4 should be shown as a concept, in development");
});

test("each step page has What AI does, What you do and See it working with honest badges", () => {
  for (const [slug, name] of steps) {
    const html = page(`journey/${slug}`);
    assert.match(html, new RegExp(`<h1>${name}</h1>`), `${slug}: heading`);
    assert.match(html, /<h2>What AI does<\/h2>/, `${slug}: no What AI does block`);
    assert.match(html, /<h2>What you do<\/h2>/, `${slug}: no What you do block`);
    const see = html.slice(html.indexOf('id="see-it-working"'), html.indexOf("</section>", html.indexOf('id="see-it-working"')));
    assert.match(see, /See it working/, `${slug}: no See it working block`);
    const cards = see.split('class="growth-see-card"').slice(1);
    assert.ok(cards.length > 0, `${slug}: nothing in See it working`);
    for (const card of cards) assert.match(card, /class="demo-badge is-(live|illustrative|dev)">(Working demo|Concept with sample data|In development)</, `${slug}: a See it working item has no badge`);
    assert.match(html, /AI finds the opportunities\. You build the relationships\./, `${slug}: no journey thread`);
    assert.match(html, /We teach you to run it\.[^]*?href="(\/aim-smart-solutions)?\/services\/train-your-team\/"/, `${slug}: no training panel linking to Train Your Team`);
    assert.match(html, /See what works\./, `${slug}: no See what works strip`);
    for (const app of ["aim-sales-lead-scoring-demo", "aim-supplier-risk-demo", "aim-property-investment-demo"]) assert.ok(html.includes(`https://aidemolab.github.io/${app}/`), `${slug}: See what works does not link to ${app}`);
  }
  // Step 4 is a concept: nothing claims to work yet.
  const four = page("journey/keep-and-grow");
  const see4 = four.slice(four.indexOf('id="see-it-working"'), four.indexOf("</section>", four.indexOf('id="see-it-working"')));
  assert.doesNotMatch(see4.replace(/<p class="growth-badges">[^]*?<\/p>/, ""), /Working demo|class="demo-try"/, "step 4 should have nothing marked as working");
  assert.match(four, /Concept, in development/, "step 4 should say it is a concept, in development");
});

test("the journey thread is on every page, and service and pillar pages link into the journey", () => {
  for (const route of routes) assert.match(page(route), /AI finds the opportunities\. You build the relationships\./, `${label(route)} has no journey thread`);
  for (const route of ["services/ai-voice-agents", "services/sales-marketing", "services/business-automation", "services/data-analytics", "services/win-more-customers", "services/save-time", "services/decide-better"]) {
    assert.match(page(route), /class="growth-links"[^]*?href="(\/aim-smart-solutions)?\/journey\//, `${route} does not link into the journey`);
  }
});

test("fonts are IBM Plex, served from this site", () => {
  const html = page("");
  assert.doesNotMatch(html, /fonts\.googleapis\.com|fonts\.gstatic\.com/, "fonts must not load from Google");
  const css = ["globals.css", "site.css", "demos.css"].map((f) => readFileSync(fileURLToPath(new URL(`../app/${f}`, import.meta.url)), "utf8")).join("");
  assert.doesNotMatch(css, /Georgia|Arial/, "old font stacks left in the CSS");
});
