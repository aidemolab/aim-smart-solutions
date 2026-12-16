// The four-step customer journey: the homepage strip, the "See it working" items, the training
// panel, the "See what works" strip, and the links that tie service and pillar pages into the
// journey. All wording comes from lib/journey.ts.
import Link from "next/link";
import { JOURNEY_THREAD, SEE_WHAT_WORKS, TRAIN_YOUR_TEAM_HREF, journeyHref, journeySteps, stepsForService, type JourneyStep, type SeeItem } from "@/lib/journey";
import DemoBadge from "./DemoBadge";

// Homepage: four numbered cards under the hero, each linking to its step page.
export function JourneyStrip() {
  return (
    <section className="section growth-journey" aria-labelledby="journey-title">
      <div className="section-intro">
        <div><h2 id="journey-title">Four steps to win more customers.</h2></div>
        <p>{JOURNEY_THREAD} Each step shows what AI does, what you do, and what you can try today.</p>
      </div>
      <JourneySteps />
    </section>
  );
}

export function JourneySteps({ current }: { current?: string }) {
  return (
    <ol className="growth-steps">
      {journeySteps.map((step) => (
        <li key={step.slug} className={`${step.stage ? "is-concept" : ""}${step.slug === current ? " is-current" : ""}`.trim() || undefined}>
          <Link className="growth-step" href={journeyHref(step)} aria-current={step.slug === current ? "page" : undefined}>
            <span className="growth-step-number" aria-hidden="true">{step.number}</span>
            <strong><span className="sr-only">Step {step.number}: </span>{step.name}</strong>
            <span className="growth-step-summary">{step.summary}</span>
            {step.stage && <span className="growth-step-stage">{step.stage}</span>}
          </Link>
        </li>
      ))}
    </ol>
  );
}

function SeeItemLink({ item }: { item: SeeItem }) {
  if (!item.href) return null;
  return item.external
    ? <a className="demo-try" href={item.href}>{item.linkLabel}</a>
    : <Link className="demo-try" href={item.href}>{item.linkLabel}</Link>;
}

export function SeeItemCard({ item }: { item: SeeItem }) {
  return (
    <article className="growth-see-card">
      <DemoBadge kind={item.status} />
      <h3>{item.title}</h3>
      <p>{item.line}</p>
      <SeeItemLink item={item} />
    </article>
  );
}

// "We teach you to run it": on every step page, linking to Train Your Team.
export function TrainingPanel({ step }: { step: JourneyStep }) {
  return (
    <aside className="growth-training" aria-labelledby="training-title">
      <h2 id="training-title">We teach you to run it.</h2>
      <p>{step.training}</p>
      <Link className="button secondary" href={TRAIN_YOUR_TEAM_HREF}>See how we train your team</Link>
    </aside>
  );
}

// "See what works": the existing dashboard demos, on fictional sample data.
export function SeeWhatWorks() {
  return (
    <section className="growth-works" aria-labelledby="works-title">
      <h2 id="works-title">See what works.</h2>
      <p>Try the dashboards we have already built. They run on fictional sample data, so you can explore them freely.</p>
      <div className="growth-see-grid">{SEE_WHAT_WORKS.map((item) => <SeeItemCard key={item.title} item={item} />)}</div>
    </section>
  );
}

// Service pages: which journey step(s) this service supports. Pillar pages: the steps its services support.
export function JourneyLinks({ services, label }: { services: string[]; label: string }) {
  const steps = journeySteps.filter((step) => services.some((slug) => stepsForService(slug).includes(step)));
  if (steps.length === 0) return null;
  return (
    <nav className="growth-links" aria-label="Customer journey">
      <p>{label}</p>
      <ul>
        {steps.map((step) => (
          <li key={step.slug}><Link href={journeyHref(step)}><span>Step {step.number}</span> {step.name}</Link></li>
        ))}
      </ul>
    </nav>
  );
}
