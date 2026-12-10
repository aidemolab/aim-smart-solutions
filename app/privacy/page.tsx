import type { Metadata } from "next";
import Link from "next/link";
import { CONTACT_EMAIL } from "@/lib/site";
import NewTabLink from "../components/NewTabLink";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: "How AIM Smart Solutions collects, uses and protects personal data under UK GDPR, including enquiries, quotes, bookings, AI call-backs and the interactive demos.",
  alternates: { canonical: "/privacy/" },
};

const processors = [
  ["Supabase", "Database and server functions for the forms, bookings and demos", "UK (London data centre); Supabase is a US company"],
  ["IONOS", "Email: sending confirmations and holding our mailbox", "UK / EU"],
  ["Google (Calendar)", "Holding booked appointments in our calendar", "Global, including the US"],
  ["Vapi", "Placing the optional AI call-back and the AI receptionist demo call to your mobile, if you ask for one", "US"],
  ["Cloudflare (Turnstile)", "Checking that form submissions come from people, not bots", "Global, including the US"],
  ["OpenRouter and the AI model provider it routes to", "Generating text in the AI demos (content generator, pharma assistant)", "US and other countries"],
  ["GitHub (GitHub Pages)", "Hosting this website; keeps standard server logs such as IP addresses", "US"],
];

const bases = [
  ["Replying to enquiries, preparing quotes and arranging bookings", "Steps taken at your request before a possible contract, and our legitimate interest in responding to people who contact us"],
  ["AI call-back", "Your consent, given by ticking the box. You can withdraw it at any time by emailing us; this does not affect calls already made"],
  ["Confirmation and reminder emails", "Providing the booking you asked for"],
  ["Security, spam prevention and daily limits", "Our legitimate interest in keeping the site and demos safe and available"],
  ["Running the demos", "Our legitimate interest in showing how our services work"],
];

const retention = [
  ["Enquiries, quote requests, bookings and related emails", "12 months after our last contact, unless we go on to work together"],
  ["Call-back consent records", "As long as we keep the related enquiry"],
  ["Demo app records", "24 hours"],
  ["Content generator inputs", "Not stored"],
  ["Hashed IP counters", "A few days"],
  ["AI receptionist demo calls", "No audio; transcript kept by Vapi for 14 days; hashed number for up to 7 days"],
  ["AI call-back records held by Vapi", "To be confirmed"],
];

export default function Privacy() {
  return (
    <main id="main" className="services-main">
      <section className="services-hero privacy-hero">
        <h1>AIM Smart Solutions Privacy Policy</h1>
        <p>This policy explains how AIM Smart Solutions uses personal data when you use this website, contact us, request a quote, book a call or try a demo. Last updated: 10 December 2026.</p>
      </section>

      <article className="privacy">
        <h2>1. Who we are</h2>
        <p>The data controller is <strong>Alaa Mostafa, a sole trader trading as AIM Smart Solutions</strong>, based in Bolton, United Kingdom.</p>
        <ul>
          <li>Postal address: to be provided</li>
          <li>Email: <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a></li>
          <li>ICO registration number: to be provided</li>
        </ul>

        <h2>2. What we collect</h2>
        <ul>
          <li><strong>Enquiry form:</strong> your first name, business name, email address, UK mobile number and message. If you choose an urgent AI call-back: your consent, the time you gave it and the wording you agreed to.</li>
          <li><strong>Quote request:</strong> your name, business name, email, mobile number, the services you select and what you tell us about them.</li>
          <li><strong>Booking a call:</strong> your name, business name (optional), email, mobile number, what you would like to discuss and the time you choose.</li>
          <li><strong>Security and fair use:</strong> a one-way scrambled (hashed) version of your IP address to apply daily limits, and the result of the Cloudflare Turnstile check.</li>
          <li><strong>AI call-back:</strong> if you ask for one, your mobile number is passed to Vapi to place the call, and the conversation is processed by Vapi and its AI providers.</li>
          <li><strong>Emails:</strong> copies of the emails we send you and receive from you are kept in our mailbox.</li>
          <li><strong>Website hosting:</strong> GitHub Pages keeps standard server logs (such as IP address and browser type) for security.</li>
        </ul>

        <h2>3. The interactive demos</h2>
        <ul>
          <li><strong>Supplier risk, sales lead scoring and property apps:</strong> the sample data is fictional. Anything you add is saved against a random identifier stored in your browser (not your name) and is <strong>deleted automatically after 24 hours</strong>. Please do not enter personal or confidential information.</li>
          <li><strong>AI Content &amp; Keyword Generator:</strong> what you type is sent to an AI service through our server to create the content. We <strong>do not store your inputs or the results</strong>. We keep only a hashed IP counter for the daily limit, deleted after a few days.</li>
          <li><strong>AI receptionist demo call:</strong> if you ask for a demo call, we collect your first name and UK mobile number. They are passed to Vapi, which places the call, and the conversation is processed by Vapi and its AI providers. The call audio is not recorded. Vapi keeps a text transcript of the call for 14 days, which only we can see. Your number is used only to place that one call; we keep a hashed version, not the number itself, for up to 7 days to apply the limit of one demo call per number a day. Please do not share personal or confidential information during the call.</li>
          <li><strong>Other demos</strong> (opportunity score, skills taster) run entirely in your browser and send nothing to us.</li>
        </ul>

        <h2>4. Why we use it and our lawful bases</h2>
        <div className="privacy-table" role="region" aria-label="Lawful bases" tabIndex={0}>
          <table>
            <thead><tr><th scope="col">What we do</th><th scope="col">Lawful basis</th></tr></thead>
            <tbody>{bases.map(([what, basis]) => <tr key={what}><th scope="row">{what}</th><td>{basis}</td></tr>)}</tbody>
          </table>
        </div>
        <p>We do not sell your data, use it for advertising, or make decisions about you by automated means that have legal or similarly significant effects.</p>

        <h2>5. Who processes data for us</h2>
        <div className="privacy-table" role="region" aria-label="Processors" tabIndex={0}>
          <table>
            <thead><tr><th scope="col">Provider</th><th scope="col">What they do for us</th><th scope="col">Where</th></tr></thead>
            <tbody>{processors.map(([name, what, where]) => <tr key={name}><th scope="row">{name}</th><td>{what}</td><td>{where}</td></tr>)}</tbody>
          </table>
        </div>

        <h2>6. International transfers</h2>
        <p>Some providers are based in, or may access data from, the United States and other countries outside the UK. Where this happens we rely on UK adequacy regulations (for example the UK–US data bridge for certified companies) or the UK International Data Transfer Agreement or Addendum included in the provider&apos;s terms.</p>

        <h2>7. How long we keep it</h2>
        <div className="privacy-table" role="region" aria-label="Retention periods" tabIndex={0}>
          <table>
            <thead><tr><th scope="col">Data</th><th scope="col">How long</th></tr></thead>
            <tbody>{retention.map(([data, period]) => <tr key={data}><th scope="row">{data}</th><td>{period}</td></tr>)}</tbody>
          </table>
        </div>

        <h2>8. Cookies and browser storage</h2>
        <p>We do not use advertising or analytics cookies. The demo apps store a random identifier in your browser so your own records show up for 24 hours. Cloudflare Turnstile may use browser data to tell people and bots apart.</p>

        <h2>9. Your rights</h2>
        <p>Under UK data protection law you can ask for a copy of your data, ask us to correct or delete it, restrict or object to how we use it, ask for it to be transferred, and withdraw consent at any time. Email <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>. We will reply within one month.</p>

        <h2 id="complaints">10. Data protection complaints</h2>
        <p>If you are unhappy with how we use your personal data, you can complain to us first. Our process:</p>
        <ol>
          <li>Email <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a> with &quot;Data protection complaint&quot; in the subject, saying what happened and what you would like us to do. Someone may complain on your behalf if you authorise them; we will check that authority first.</li>
          <li>We acknowledge your complaint within 30 days of receiving it.</li>
          <li>We look into it without undue delay, and may ask you for more information.</li>
          <li>We tell you the outcome and what we have done, without undue delay.</li>
        </ol>
        <p>You also have the right to complain to the Information Commissioner&apos;s Office (ICO) at <NewTabLink href="https://ico.org.uk/make-a-complaint/">ico.org.uk/make-a-complaint</NewTabLink> or on 0303 123 1113. The ICO usually expects you to raise the matter with us first.</p>

        <h2 id="google-sign-in">11. Google sign-in used by our own tools (&quot;Hermes OVH&quot;)</h2>
        <p><strong>What it is.</strong> &quot;Hermes OVH&quot; is the name of the Google sign-in we use. Only AIM Smart Solutions&apos; own tools use it. They run Google Colab jobs and access Google Drive for the account owner. It is not offered to visitors, and visitors do not sign in with it.</p>
        <p><strong>What is accessed, and why.</strong> The tools reach the account owner&apos;s Google Drive files and Colab notebooks, only to run our own jobs, such as processing data and saving the results.</p>
        <p><strong>Your data.</strong> We do not sell this data or share it with anyone else. We use it only to run these jobs.</p>
        <p><strong>Deletion and revoking access.</strong> To ask for deletion, email <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>. To revoke access yourself, go to Google Account → Security → Third-party access, choose &quot;Hermes OVH&quot; and select Remove access.</p>

        <h2>12. Changes to this policy</h2>
        <p>We will update this page if our use of data changes, and show the date of the latest version at the top.</p>

        <p className="privacy-back"><Link href="/terms/">Terms and Conditions</Link> · <Link href="/contact/">Contact us</Link> · <Link href="/">Back to the homepage</Link></p>
      </article>
    </main>
  );
}
