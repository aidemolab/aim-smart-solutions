import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SITE_URL } from "@/lib/site";
import { JOURNEY_THREAD, PILOT_LINE, journeyHref, journeyStepBySlug, journeySteps } from "@/lib/journey";
import { serviceBySlug } from "../../services/data";
import { CtaBand } from "../../components/Blocks";
import DemoBadge from "../../components/DemoBadge";
import { JourneyBar, SeeItemCard, TrainingPanel } from "../../components/Journey";

type Params = { params: Promise<{ slug: string }> };

export function generateStaticParams() {
  return journeySteps.map((step) => ({ slug: step.slug }));
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const step = journeyStepBySlug((await params).slug);
  if (!step) return {};
  return {
    title: step.seoTitle,
    description: step.metaDescription,
    alternates: { canonical: journeyHref(step) },
    openGraph: { title: `Step ${step.number}: ${step.name} | AIM Smart Solutions`, description: step.metaDescription, images: [{ url: "/og-v3.png", width: 1200, height: 630, alt: "AIM Smart Solutions" }] },
  };
}

// A journey step: what AI does, what you do, and what you can see working today.
export default async function JourneyStepPage({ params }: Params) {
  const step = journeyStepBySlug((await params).slug);
  if (!step) notFound();
  const index = journeySteps.indexOf(step);
  const prev = journeySteps[index - 1];
  const next = journeySteps[index + 1];
  const services = step.services.map(serviceBySlug).filter((service) => service !== undefined);
  const crumb = `Step ${step.number}: ${step.name}`;

  return (
    <main id="main" className="services-main growth-page">
      <section className="services-hero growth-hero">
        <nav aria-label="Breadcrumb" className="breadcrumbs">
          <ol>
            <li><Link href="/">Home</Link></li>
            <li aria-current="page">{crumb}</li>
          </ol>
        </nav>
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify({
          "@context": "https://schema.org", "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: "Home", item: `${SITE_URL}/` },
            { "@type": "ListItem", position: 2, name: crumb, item: `${SITE_URL}${journeyHref(step)}` },
          ],
        }) }} />
        <JourneyBar on={[step.number]} current={step.number} label={<>Step {step.number} of {journeySteps.length}{step.stage && <span className="growth-stage">{step.stage}</span>}</>} />
        <p className="growth-pain"><span className="sr-only">The pain: </span>“{step.pain}”</p>
        <h1>{step.name}</h1>
        <p className="service-tagline">{JOURNEY_THREAD}</p>
        <p>{step.intro}</p>
      </section>

      <section className="growth-blocks" aria-label={`${step.name}: who does what`}>
        <article className="growth-block is-ai">
          <h2>What AI does</h2>
          <ul>{step.aiDoes.map((line) => <li key={line}>{line}</li>)}</ul>
        </article>
        <article className="growth-block is-you">
          <h2>What you do</h2>
          <ul>{step.youDo.map((line) => <li key={line}>{line}</li>)}</ul>
        </article>
      </section>

      <section className="growth-see" id="see-it-working" aria-labelledby="see-title">
        <h2 id="see-title">See it working</h2>
        <div className="growth-see-grid">{step.seeIt.map((item) => <SeeItemCard key={item.title} item={item} />)}</div>
        <p className="growth-pilot">{PILOT_LINE}</p>
        <p className="growth-badges">
          <span><DemoBadge kind="Working demo" /> works today</span>
          <span><DemoBadge kind="Concept with sample data" /> runs on fictional data</span>
          <span><DemoBadge kind="In development" /> nothing to try yet</span>
        </p>
      </section>

      <div className="growth-training-wrap"><TrainingPanel step={step} /></div>

      <CtaBand title={`Could step ${step.number} help your business?`} body="Book a free customer growth call. We will look at where your business is losing customers and the first step worth taking." />

      <section className="related-services" aria-labelledby="related-title">
        <h2 id="related-title">The services behind this step</h2>
        <ul>{services.map((item) => <li key={item.slug}><Link href={`/services/${item.slug}/`}><strong>{item.name}</strong><span>{item.tagline}</span></Link></li>)}</ul>
      </section>

      <nav className="service-pager growth-pager" aria-label="Journey steps">
        {prev ? <Link className="pager-link" href={journeyHref(prev)} rel="prev"><span>← Previous step</span><strong>{prev.number}. {prev.name}</strong></Link> : <span />}
        <Link className="button secondary pager-demo" href="/#journey">See the whole journey</Link>
        {next ? <Link className="pager-link is-next" href={journeyHref(next)} rel="next"><span>Next step →</span><strong>{next.number}. {next.name}</strong></Link> : <span />}
      </nav>
    </main>
  );
}
