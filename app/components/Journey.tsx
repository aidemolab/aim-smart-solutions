// The customer journey, the spine of the site. All wording comes from lib/journey.ts.
//   JourneyMap  - the homepage map: a drawn road through four stops (pain -> fix -> services).
//   JourneyBar  - a mini four-stop stepper for step, service and pain pages.
//   SeeItemCard, TrainingPanel - parts of the step pages.
// The map is an ordered list of real headings and links; the drawn road is decorative
// (aria-hidden) and the page works the same without JavaScript.
import Link from "next/link";
import {
  JOURNEY_THREAD, TRAINING, journeyHref, journeySteps, type JourneyStep, type SeeItem,
} from "@/lib/journey";
import { serviceBySlug } from "../services/data";
import DemoBadge from "./DemoBadge";
import JourneyMapMotion from "./JourneyMapMotion";

const serviceName = (slug: string) => serviceBySlug(slug)?.name ?? slug;

// The road, drawn in a 1000 x 160 box: stops at x = 125, 375, 625, 875 on the centre line.
// Each stretch bends away from the card it leads to, so the road winds between them.
const Y = 80;
const STOP_X = [125, 375, 625, 875];
const segment = (x1: number, x2: number, bend: number) => {
  const dx = (x2 - x1) * 0.42;
  return `M${x1},${Y} C${x1 + dx},${Y + bend} ${x2 - dx},${Y + bend} ${x2},${Y}`;
};
// Stretch n leads into stop n (stretch 5 runs from stop 4 to the finish flag).
const ROAD = [
  segment(0, STOP_X[0], 26),
  segment(STOP_X[0], STOP_X[1], -44),
  segment(STOP_X[1], STOP_X[2], 44),
  segment(STOP_X[2], STOP_X[3], -44),
  segment(STOP_X[3], 1000, 26),
];

function Road() {
  return (
    <svg className="jmap-road" viewBox="0 0 1000 160" preserveAspectRatio="none" aria-hidden="true" focusable="false">
      {ROAD.map((d, i) => {
        const n = i + 1;
        const concept = n >= 4; // the road into step 4 and on to the finish is not built yet
        return (
          <g key={n} className={`jseg jseg-${n}${concept ? " is-concept" : ""}`}>
            <path className="jseg-edge" d={d} />
            <path className="jseg-base" d={d} />
            {!concept && <path className="jseg-lane" d={d} />}
          </g>
        );
      })}
    </svg>
  );
}

function StopCard({ step }: { step: JourneyStep }) {
  return (
    <article className="jstop-card">
      <p className="jstop-pain"><span className="sr-only">The pain: </span>“{step.pain}”</p>
      <span className="jstop-arrow" aria-hidden="true" />
      <h3 className="jstop-name"><span className="sr-only">Step {step.number}: </span>{step.name}</h3>
      {step.stage && <p className="jstop-stage">{step.stage}</p>}
      <p className="jstop-line">{step.summary}</p>
      <ul className="jstop-chips" aria-label={`Services for step ${step.number}`}>
        {step.services.map((slug) => <li key={slug}><Link href={`/services/${slug}/`}>{serviceName(slug)}</Link></li>)}
      </ul>
      <Link className="jstop-more" href={journeyHref(step)}>See step {step.number}</Link>
    </article>
  );
}

export function JourneyMap() {
  return (
    <section className="jmap-section" id="journey" aria-labelledby="journey-title">
      <div className="jmap-intro">
        <h2 id="journey-title">Every pain has a step that fixes it.</h2>
        <p>Find the line that sounds like your week. Each one opens the step that fixes it, and the services that do the work. {JOURNEY_THREAD}</p>
      </div>
      <div className="jmap" data-jmap="">
        <p className="jmap-start"><span className="jmap-pin" aria-hidden="true" /><span>Where you are now: <strong>losing customers</strong></span></p>
        <Road />
        <ol className="jmap-stops">
          {journeySteps.map((step) => (
            <li key={step.slug} className={`jstop jstop-${step.number}${step.stage ? " is-concept" : ""}`}>
              <span className="jstop-node" aria-hidden="true">{step.number}</span>
              <StopCard step={step} />
            </li>
          ))}
        </ol>
        <p className="jmap-finish"><span className="jmap-flag" aria-hidden="true" /><span>More customers, coming back</span></p>
      </div>
      <aside className="jmap-training" aria-labelledby="jmap-training-title">
        <h3 id="jmap-training-title">{`${TRAINING.title}: built for you, taught to you`}</h3>
        <p>Training runs underneath all four steps, so you and your team can run what we build.</p>
        <ul className="jstop-chips">
          {TRAINING.services.map((slug) => <li key={slug}><Link href={`/services/${slug}/`}>{serviceName(slug)}</Link></li>)}
          <li><Link href={TRAINING.href}>How we train your team</Link></li>
        </ul>
      </aside>
      <JourneyMapMotion />
    </section>
  );
}

// A mini four-stop stepper. `on` lists the highlighted stops; `current` marks the page's own step.
export function JourneyBar({ on, current, label, next }: {
  on: JourneyStep["number"][];
  current?: JourneyStep["number"];
  label: React.ReactNode;
  next?: JourneyStep;
}) {
  return (
    <nav className="jbar" aria-label="Customer journey">
      <p className="jbar-label">{label}</p>
      <ol className="jbar-steps">
        {journeySteps.map((step) => {
          const lit = on.includes(step.number);
          return (
            <li key={step.slug} className={`${lit ? "is-on" : ""}${step.stage ? " is-concept" : ""}`.trim() || undefined}>
              <Link href={journeyHref(step)} aria-current={current === step.number ? "page" : undefined}>
                <span className="jbar-dot" aria-hidden="true">{step.number}</span>
                <span className="jbar-name"><span className="sr-only">Step {step.number}: </span>{step.name}{lit && current !== step.number && <span className="sr-only"> (relevant here)</span>}</span>
              </Link>
            </li>
          );
        })}
      </ol>
      {next && <p className="jbar-next"><Link href={journeyHref(next)}>{`Next step: ${next.name}`}</Link></p>}
    </nav>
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

// "We teach you to run it": on every step page, linking to the training services.
export function TrainingPanel({ step }: { step: JourneyStep }) {
  return (
    <aside className="growth-training" aria-labelledby="training-title">
      <h2 id="training-title">{`${TRAINING.title}.`}</h2>
      <p>{step.training}</p>
      <Link className="button secondary" href={TRAINING.href}>See how we train your team</Link>
    </aside>
  );
}
