// A pillar page: the pillar's promise and pain lines, then a card for each of its services.
// Copy comes from lib/site.ts and app/services/data.ts, shared with the homepage and /services/.
import Link from "next/link";
import { SITE_URL, type Pillar } from "@/lib/site";
import { serviceBySlug } from "./data";
import { CtaBand } from "../components/Blocks";
import { JourneyBar } from "../components/Journey";
import { PAIN_PAGES, journeySteps } from "@/lib/journey";

export default function PillarPage({ pillar }: { pillar: Pillar }) {
  const services = pillar.services.map(serviceBySlug).filter((service) => service !== undefined);
  // Each pain page lights the steps it serves (lib/journey.ts PAIN_PAGES).
  const pain = PAIN_PAGES[pillar.id];
  const steps = journeySteps.filter((step) => pain.steps.includes(step.number));
  const journey = {
    text: pain.journey,
    label: steps.length === journeySteps.length ? "Runs underneath all four steps of the journey"
      : `Fixed in ${steps.map((step) => `step ${step.number}: ${step.name}`).join(" and ")}`,
  };
  return (
    <main id="main" className="services-main">
      <section className="services-hero pillar-hero">
        <nav aria-label="Breadcrumb" className="breadcrumbs">
          <ol>
            <li><Link href="/">Home</Link></li>
            <li aria-current="page">{pillar.name}</li>
          </ol>
        </nav>
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify({
          "@context": "https://schema.org", "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: "Home", item: `${SITE_URL}/` },
            { "@type": "ListItem", position: 2, name: pillar.name, item: `${SITE_URL}/services/${pillar.id}/` },
          ],
        }) }} />
        <JourneyBar on={pain.steps} label={journey.label} />
        <div className="pillar-section-head">
          <div>
            <h1>{pillar.name}</h1>
            <p className="pillar-promise">{pillar.promise}</p>
            <p>{journey.text}</p>
          </div>
          <ul className="pillar-problems" aria-label="Sounds familiar?">
            {pillar.problems.map((problem) => <li key={problem}>{problem}</li>)}
          </ul>
        </div>
      </section>

      <section className="pillar-page-services" aria-labelledby="pillar-services-title">
        <h2 id="pillar-services-title" className="sr-only">{pillar.name} services</h2>
        <ul className="pillar-service-cards">
          {services.map((service) => (
            <li key={service.slug}>
              <Link className="pillar-service-card" href={`/services/${service.slug}/`}>
                <h3>{service.name}</h3>
                <p>{service.tagline}</p>
                <span className="pillar-service-more">Explore {service.name}</span>
              </Link>
            </li>
          ))}
        </ul>
        <p className="pillar-page-all"><Link href="/services/">See all nine services</Link></p>
      </section>

      <CtaBand title="Not sure which service fits?" body="That is what the free call is for. We will start with your business and find the first improvement worth making." />
    </main>
  );
}
