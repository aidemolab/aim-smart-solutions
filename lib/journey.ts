// The four-step customer journey (Stage 2, confirmed by Alaa on 15 Dec 2026).
// Every journey wording, status and link lives here, so a step name, a badge or a demo link
// changes in one place. Page URLs: /journey/<slug>/. Existing service pages keep their URLs.

// The thread shown on every page (site footer) and on the journey pages.
export const JOURNEY_THREAD = "AI finds the opportunities. You build the relationships.";

// How we run it: a supervised pilot with founding clients.
export const PILOT_LINE = "We are building this journey with a small group of founding clients, in a supervised pilot.";

// Badge on each "See it working" item. Uses DemoBadge.
//   "Working demo": it works for real today.
//   "Concept with sample data": it runs, but on fictional sample data.
//   "In development": nothing to try yet.
export type JourneyStatus = "Working demo" | "Concept with sample data" | "In development";

export type SeeItem = {
  title: string;
  line: string;
  status: JourneyStatus;
  href?: string; // an existing demo; leave out while in development
  external?: boolean; // a standalone demo app (opens in the same tab, like elsewhere on the site)
  linkLabel?: string;
};

export type JourneyStep = {
  number: 1 | 2 | 3 | 4;
  slug: string;
  name: string;
  summary: string; // one line for the homepage strip
  stage?: string; // shown on the strip and the page when the whole step is not built yet
  seoTitle: string;
  metaDescription: string; // 160 characters or fewer
  intro: string;
  aiDoes: string[];
  youDo: string[];
  seeIt: SeeItem[];
  services: string[]; // existing service slugs this step uses (re-linked, URLs unchanged)
  training: string; // the "We teach you to run it" panel
};

export const TRAIN_YOUR_TEAM_HREF = "/services/train-your-team/";

export const journeySteps: JourneyStep[] = [
  {
    number: 1,
    slug: "get-found",
    name: "Get found",
    summary: "Show up where local customers are searching, with posts and videos that explain what you do.",
    seoTitle: "Get Found Online: AI Marketing for Small Businesses",
    metaDescription: "Step 1 of the customer journey: AI drafts your social posts, content plan and local keyword ideas, and you check them and speak to the people who reply.",
    intro: "Customers cannot choose you if they cannot find you. AI does the drafting and the searching for ideas, so keeping your business visible does not depend on having a quiet week.",
    aiDoes: [
      "Drafts social posts and a week-long content plan from a short description of your business.",
      "Suggests the local search words customers use to look for a business like yours.",
      "Helps plan short promo and explainer videos that show what you actually do.",
    ],
    youDo: [
      "Check every draft and keep it in your own voice before anything is posted.",
      "Decide what to promote and when.",
      "Reply to the people who get in touch.",
    ],
    seeIt: [
      { title: "AI Content & Keyword Generator", line: "Describe your business and get social posts, a content plan and local keyword ideas.", status: "Working demo", href: "/services/sales-marketing/#demo", linkLabel: "Try the generator" },
      { title: "AIM video showreel", line: "A short reel of explainer and demo videos made for AIM.", status: "Working demo", href: "/services/video-production/#demo", linkLabel: "Watch the showreel" },
    ],
    services: ["sales-marketing", "video-production"],
    training: "We show you how to brief the AI, check what it drafts and keep posting in your own voice, so it keeps working after we hand it over.",
  },
  {
    number: 2,
    slug: "never-miss-an-enquiry",
    name: "Never miss an enquiry",
    summary: "Every call and web enquiry gets a prompt reply, and you get the details straight away.",
    seoTitle: "Never Miss an Enquiry: AI Receptionist and Auto-Replies",
    metaDescription: "Step 2 of the customer journey: an AI receptionist answers calls you cannot take, every web enquiry gets an instant reply, and you get the details at once.",
    intro: "When you are on a job or with a customer, the next enquiry can go to whoever answers first. AI gives every caller and every web enquiry a prompt, polite first reply.",
    aiDoes: [
      "Answers calls when you cannot, handles routine questions and takes the caller's details.",
      "Sends every website enquiry an instant acknowledgement by email.",
      "Alerts you straight away with what the customer needs.",
    ],
    youDo: [
      "Call the customer back and have the real conversation.",
      "Decide what the AI should and should not say about your business.",
      "Choose when it hands over to you.",
    ],
    seeIt: [
      { title: "AI Receptionist live demo", line: "Enter your first name and UK mobile, and our AI receptionist phones you for a short demo.", status: "Working demo", href: "/services/ai-voice-agents/#demo", linkLabel: "Get a demo call" },
      { title: "Enquiry journey", line: "Send an enquiry, get an instant acknowledgement, and the owner gets an alert.", status: "Working demo", href: "/business-enquiry/", linkLabel: "Try the enquiry journey" },
    ],
    services: ["ai-voice-agents", "business-automation"],
    training: "We teach you to update what the receptionist says, read the enquiry alerts and change the auto-reply yourself.",
  },
  {
    number: 3,
    slug: "follow-up-and-win",
    name: "Follow up and win",
    summary: "Quotes arrive complete, bookings fit your diary, and you know which leads to call first.",
    seoTitle: "Follow Up Leads: Quotes, Bookings and Lead Scoring",
    metaDescription: "Step 3 of the customer journey: AI gathers quote details, offers booking times and ranks your leads, and you make the call and win the work.",
    intro: "Leads go cold while quotes wait for missing details and diaries are agreed by email. AI does the gathering and the sorting, so your time goes on the conversations that win work.",
    aiDoes: [
      "Asks the guided questions a quote needs, so requests arrive complete.",
      "Offers times from your live availability and sends the confirmation.",
      "Ranks your leads so you can see who to call first.",
    ],
    youDo: [
      "Prepare and send the quote.",
      "Make the call and agree the work.",
      "Decide which leads are worth your time.",
    ],
    seeIt: [
      { title: "Instant quote request", line: "Choose the services you need and answer a few guided questions.", status: "Working demo", href: "/instant-quote/", linkLabel: "Try the quote request" },
      { title: "Online booking", line: "Pick a time from live availability and receive an email confirmation.", status: "Working demo", href: "/book-appointment/", linkLabel: "See live availability" },
      { title: "Sales Lead Scoring Dashboard", line: "Tune a fictional sales pipeline and see which leads to call first.", status: "Concept with sample data", href: "https://aidemolab.github.io/aim-sales-lead-scoring-demo/", external: true, linkLabel: "Open the dashboard" },
    ],
    services: ["business-automation", "data-analytics"],
    training: "We teach you to change the quote questions, manage your booking times and read the lead scores, so the follow-up stays in your hands.",
  },
  {
    number: 4,
    slug: "keep-and-grow",
    name: "Keep and grow",
    summary: "Look after the customers you have and spot the chances for repeat work.",
    stage: "Concept, in development",
    seoTitle: "Keep Customers and Grow Repeat Business with AI",
    metaDescription: "Step 4 of the customer journey, in development: AI reminds you who is due a follow-up and shows patterns in your figures; you keep the relationships.",
    intro: "Winning a customer is the start. This step is about keeping in touch at the right time and seeing where repeat work comes from. It is a concept we are developing with our founding clients.",
    aiDoes: [
      "Reminds you which customers are due a check-in or a follow-up.",
      "Brings your figures into one view, so you can see where repeat work comes from.",
    ],
    youDo: [
      "Keep in touch personally and look after the relationship.",
      "Decide which customers to focus on.",
    ],
    seeIt: [
      { title: "Customer follow-up reminders", line: "Being designed with our founding clients. There is nothing to try yet.", status: "In development" },
    ],
    services: ["data-analytics", "ai-consultancy"],
    training: "As this step is built, we will teach you to read the reminders and the dashboard and decide what to act on.",
  },
];

export const journeyHref = (step: JourneyStep) => `/journey/${step.slug}/`;
export const journeyStepBySlug = (slug: string) => journeySteps.find((step) => step.slug === slug);
// The steps that use a service, for re-linking service and pillar pages into the journey.
export const stepsForService = (slug: string) => journeySteps.filter((step) => step.services.includes(slug));

// "See what works": the existing dashboard demos (all on fictional sample data).
export const SEE_WHAT_WORKS: SeeItem[] = [
  { title: "Sales Lead Scoring Dashboard", line: "Know which leads to call first instead of guessing.", status: "Concept with sample data", href: "https://aidemolab.github.io/aim-sales-lead-scoring-demo/", external: true, linkLabel: "Open the dashboard" },
  { title: "Supplier Risk Scoring Dashboard", line: "Spot risky suppliers before a delay or price rise hits your business.", status: "Concept with sample data", href: "https://aidemolab.github.io/aim-supplier-risk-demo/", external: true, linkLabel: "Open the dashboard" },
  { title: "Property Investment Analysis Dashboard", line: "Check whether a property's numbers stack up before you commit.", status: "Concept with sample data", href: "https://aidemolab.github.io/aim-property-investment-demo/", external: true, linkLabel: "Open the dashboard" },
];
