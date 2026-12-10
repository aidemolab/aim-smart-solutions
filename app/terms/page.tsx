import type { Metadata } from "next";
import Link from "next/link";
import { CONTACT_EMAIL } from "@/lib/site";

export const metadata: Metadata = {
  title: "Terms and Conditions",
  description: "The terms on which AIM Smart Solutions provides AI, automation, data, training and consultancy services to business customers, including payment, invoices and cancellation.",
  alternates: { canonical: "/terms/" },
};

const payments = [
  ["Payment link", "Fixed-price Services, such as training sessions or set packages", "In full at the time of purchase, before the Service is delivered"],
  ["Invoice: project work", "Bespoke builds and consultancy", "50% deposit before work starts; the remaining 50% within 15 days of the balance invoice, as set out in the Order"],
  ["Invoice: monthly retainer or support", "Ongoing support, running and tuning", "Monthly in advance, at the start of each month"],
];

export default function Terms() {
  return (
    <main id="main" className="services-main">
      <section className="services-hero privacy-hero">
        <h1>AIM Smart Solutions Terms and Conditions</h1>
        <p>These terms apply when a business buys services from AIM Smart Solutions. Last updated: 10 December 2026.</p>
      </section>

      <article className="privacy">
        <h2>1. About us and who these terms are for</h2>
        <p>These terms apply when you buy AI, automation, data, training or consultancy services (&quot;Services&quot;) from <strong>Alaa Mostafa, a sole trader trading as AIM Smart Solutions</strong> (&quot;we&quot;, &quot;us&quot;), postal address to be provided, <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.</p>
        <p>We sell to <strong>business customers only</strong>. By buying, you confirm you are acting for a business, trade or profession, not as a consumer, and that you have authority to agree to these terms for that business.</p>

        <h2>2. How a contract is made</h2>
        <p>A contract between us starts when one of these happens, whichever is first:</p>
        <ul>
          <li>you pay through one of our payment links for a fixed-price Service;</li>
          <li>you accept our written proposal, quote or statement of work (by email is fine); or</li>
          <li>you pay an invoice or deposit we have sent you.</li>
        </ul>
        <p>The proposal, quote, statement of work or payment-link description (the &quot;Order&quot;) sets out what we will deliver, the price and any timings. If the Order and these terms disagree, the Order wins for that engagement.</p>

        <h2>3. Fees and VAT</h2>
        <p>Fees are as stated in the Order, in pounds sterling. We are not currently registered for VAT, so no VAT is charged. If we register, we will tell you, and VAT will be added at the applicable rate to invoices issued from the registration date.</p>
        <p>Costs of third-party tools needed for your solution (for example phone numbers, call minutes, AI usage or software subscriptions) are paid by you, directly or re-charged at cost, as set out in the Order.</p>

        <h2>4. Paying by payment link and paying by invoice</h2>
        <p>We take payment through Stripe, which processes card and bank payments for us. We never see or store your full card details.</p>
        <div className="privacy-table" role="region" aria-label="How and when you pay" tabIndex={0}>
          <table>
            <thead><tr><th scope="col">How you pay</th><th scope="col">Used for</th><th scope="col">When payment is due</th></tr></thead>
            <tbody>{payments.map(([how, use, due]) => <tr key={how}><th scope="row">{how}</th><td>{use}</td><td>{due}</td></tr>)}</tbody>
          </table>
        </div>
        <p>Invoices are payable within 14 days of the invoice date unless the Order says otherwise. For a large project, we may agree longer terms of up to 30 days as an exception, and only if the Order says so in writing. You can pay through the Stripe link on the invoice or by bank transfer to the details shown on it.</p>

        <h2>5. Late payment</h2>
        <p>If an invoice is not paid by its due date:</p>
        <ol>
          <li>we may charge statutory interest and fixed compensation under the Late Payment of Commercial Debts (Interest) Act 1998, at 8% a year above the Bank of England base rate, plus £40, £70 or £100 depending on the size of the debt, and reasonable recovery costs;</li>
          <li>we may pause work and any systems we run for you, after giving you written notice; and</li>
          <li>we may hold back deliverables and handover until the invoice is paid.</li>
        </ol>
        <p>If you dispute an invoice, tell us in writing before its due date and pay any part not in dispute.</p>

        <h2>6. Cancellation, rescheduling and refunds</h2>
        <ul>
          <li><strong>Training sessions and workshops:</strong> you can move a booked session free of charge with at least 48 hours&apos; notice. With less notice, the session counts as delivered.</li>
          <li><strong>Project work:</strong> if you cancel after work has started, the deposit is non-refundable and you pay for work done up to the cancellation date.</li>
          <li><strong>Retainers:</strong> see section 12 for notice.</li>
          <li><strong>Refunds:</strong> fees for Services already delivered, and deposits, are non-refundable, except where we have failed to deliver what the Order describes and have not put it right within a reasonable time after you tell us in writing.</li>
        </ul>

        <h2>7. Your responsibilities</h2>
        <p>You agree to:</p>
        <ul>
          <li>give us accurate information and timely access to the accounts, systems, phone numbers and people we need;</li>
          <li>review what we build, and any AI output, before using it with your customers;</li>
          <li>have the right, and any consent needed, to use the contact lists and personal data you give us, and follow the law on calls, texts and marketing (including telling callers when they are speaking to AI where required); and</li>
          <li>not use our Services for anything unlawful, deceptive or harmful.</li>
        </ul>
        <p>Delays caused by missing access or information may move our timelines.</p>

        <h2>8. AI outputs and third-party platforms</h2>
        <p>We use reasonable skill and care. However:</p>
        <ul>
          <li>AI outputs, including voice agent answers, can be wrong or incomplete. You are responsible for checking them before relying on them, especially for customer-facing, legal, financial or medical matters.</li>
          <li>We do not guarantee particular business results, such as more sales or a set number of leads.</li>
          <li>Your solution may run on third-party platforms (for example Vapi, Supabase, OpenRouter, Google or telecom networks). We are not responsible for their outages, price or feature changes, or errors, and your use of them may be subject to their own terms. If a change removes something you rely on, we will tell you and suggest a workable fix.</li>
          <li>We do not give legal, accounting, tax or regulated financial advice.</li>
        </ul>

        <h2>9. Intellectual property</h2>
        <ul>
          <li>Your content, data and branding stay yours. You let us use them only to deliver the Services.</li>
          <li>Once you have paid in full, deliverables made specifically for you (such as your automations, dashboards, course materials and documentation) are yours to use in your business.</li>
          <li>We keep ownership of our own tools, templates, methods and reusable code, and give you a permanent licence to use them as part of your deliverables.</li>
          <li>We describe work we have done for you, anonymised, only with your permission.</li>
        </ul>

        <h2>10. Data protection and confidentiality</h2>
        <ul>
          <li>How we handle personal data about you is set out in our <Link href="/privacy/">Privacy Policy</Link>.</li>
          <li>Where we handle your customers&apos; or staff&apos;s personal data for you (for example callers to a voice agent), you are the controller and we act as your processor, only on your instructions. Before go-live we agree a data processing agreement covering call recording, retention, who can access data and which AI providers process it.</li>
          <li>Each of us keeps the other&apos;s confidential information private and uses it only for this contract, unless the law requires disclosure.</li>
        </ul>

        <h2>11. Limitation of liability</h2>
        <ul>
          <li>Our total liability to you under or in connection with any contract is limited to the fees you paid us in the 12 months before the claim.</li>
          <li>We are not liable for indirect or consequential loss, or for loss of profit, revenue, business, goodwill or data.</li>
          <li>Nothing in these terms limits liability for death or personal injury caused by negligence, for fraud, or for anything else the law does not allow us to limit.</li>
        </ul>

        <h2>12. Ending the contract, events outside our control, changes, law</h2>
        <ul>
          <li><strong>Retainers:</strong> either of us can end a retainer with 30 days&apos; written notice. Fees for the notice period remain payable.</li>
          <li><strong>Serious breach:</strong> either of us can end the contract straight away by written notice if the other seriously breaks these terms and does not put it right within 14 days of being asked.</li>
          <li><strong>On ending:</strong> you pay for work done to that date; we provide reasonable handover help at our hourly rate.</li>
          <li><strong>Events outside our control:</strong> neither of us is liable for delay caused by events beyond reasonable control, such as major platform outages, power or network failures or illness.</li>
          <li><strong>Changes:</strong> we may update these terms; the version in force when an Order is made applies to that Order.</li>
          <li><strong>Law:</strong> these terms are governed by the law of England and Wales, and the courts of England and Wales have exclusive jurisdiction.</li>
        </ul>

        <p className="privacy-back"><Link href="/privacy/">Privacy Policy</Link> · <Link href="/contact/">Contact us</Link> · <Link href="/">Back to the homepage</Link></p>
      </article>
    </main>
  );
}
