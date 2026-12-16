"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { withBase } from "@/lib/base-path";
import { BOOKING_CTA, pillars } from "@/lib/site";
import { TRAINING, journeyHref, journeySteps } from "@/lib/journey";
import { serviceBySlug } from "../services/data";
import { CONTACT_SECTION } from "./ContactCrumbs";

const links = [
  { href: "/about/", label: "About AIM" },
  { href: "/contact/", label: "Contact" },
];

// "Your journey": the four steps, each with the services that fix it, then training (under all
// four steps), All services and the four everyday-pain pages.
function JourneyMenu({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname() ?? "/";
  const here = (href: string) => (pathname.startsWith(href) ? "page" : undefined);
  return (
    <div className="services-menu journey-menu">
      {journeySteps.map((step) => (
        <div key={step.slug} className={`services-menu-group${step.stage ? " is-concept" : ""}`}>
          <Link className="services-menu-pillar journey-menu-step" href={journeyHref(step)} onClick={onNavigate} aria-current={here(journeyHref(step))}>
            <span className="journey-menu-num" aria-hidden="true">{step.number}</span><span className="sr-only">Step {step.number}: </span>{step.name}
          </Link>
          {step.services.map((slug) => (
            <Link key={slug} href={`/services/${slug}/`} onClick={onNavigate} aria-current={here(`/services/${slug}/`)}>{serviceBySlug(slug)?.name}</Link>
          ))}
        </div>
      ))}
      <div className="services-menu-group journey-menu-training">
        <Link className="services-menu-pillar journey-menu-step" href={TRAINING.href} onClick={onNavigate} aria-current={here(TRAINING.href)}>{TRAINING.title}</Link>
        {TRAINING.services.map((slug) => (
          <Link key={slug} href={`/services/${slug}/`} onClick={onNavigate} aria-current={here(`/services/${slug}/`)}>{serviceBySlug(slug)?.name}</Link>
        ))}
      </div>
      <div className="journey-menu-foot">
        <Link href="/services/" onClick={onNavigate} aria-current={pathname === "/services/" ? "page" : undefined}>All services</Link>
        <span>Start from a pain:</span>
        {pillars.map((pillar) => <Link key={pillar.id} href={`/services/${pillar.id}/`} onClick={onNavigate} aria-current={here(`/services/${pillar.id}/`)}>{pillar.name}</Link>)}
      </div>
    </div>
  );
}

export default function SiteHeader() {
  const pathname = usePathname() ?? "/";
  const [open, setOpen] = useState(false);
  // Booking, enquiry and quote pages belong to the Contact section, so Contact stays highlighted there.
  const isCurrent = (href: string) => pathname === href || pathname === href.replace(/\/$/, "")
    || (href === "/contact/" && CONTACT_SECTION.some((path) => pathname.startsWith(path)));
  const close = () => setOpen(false);
  // On the booking page the booking button would only reload the same page, so it is hidden there.
  const onBooking = pathname.startsWith(BOOKING_CTA.href.replace(/\/$/, ""));
  // Homepage only: the hero has its own booking button, so the header one fades out while the
  // hero's is on screen and fades back once the visitor scrolls past it.
  const onHome = pathname === "/";
  const [heroCtaVisible, setHeroCtaVisible] = useState(true);
  useEffect(() => {
    if (!onHome) return;
    const target = document.querySelector(".funnel-hero .hero-actions .button.primary");
    if (!target) return;
    const headerHeight = Math.round(document.querySelector(".site-header")?.getBoundingClientRect().height ?? 0);
    const observer = new IntersectionObserver(([entry]) => setHeroCtaVisible(entry.isIntersecting), { rootMargin: `-${headerHeight}px 0px 0px 0px` });
    observer.observe(target);
    return () => observer.disconnect();
  }, [onHome]);
  const hideCta = onHome && heroCtaVisible;

  // Close the mobile menu with Escape.
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <header className={`site-header${onBooking ? " no-cta" : ""}`}>
      <Link className="brand" href="/" aria-label="AIM Smart Solutions home">
        <img src={withBase("/aim-logo.webp")} alt="AIM Smart Solutions" width={320} height={208} />
      </Link>

      <nav className="main-nav" aria-label="Main navigation">
        <Link href="/" aria-current={isCurrent("/") ? "page" : undefined}>Home</Link>
        <div className="nav-dropdown">
          <Link href="/#journey" aria-current={pathname.startsWith("/services") || pathname.startsWith("/journey") ? "page" : undefined} aria-haspopup="true">Your journey <span aria-hidden="true">▾</span></Link>
          <div className="nav-dropdown-panel"><JourneyMenu /></div>
        </div>
        {links.map((link) => <Link key={link.href} href={link.href} aria-current={isCurrent(link.href) ? "page" : undefined}>{link.label}</Link>)}
      </nav>

      {!onBooking && <Link className={`nav-cta${hideCta ? " is-hidden" : ""}`} href={BOOKING_CTA.href} aria-hidden={hideCta || undefined} tabIndex={hideCta ? -1 : undefined}><span className="cta-long">{BOOKING_CTA.label}</span><span className="cta-short">Book a call</span></Link>}

      <button type="button" className="menu-toggle" aria-expanded={open} aria-controls="mobile-menu" onClick={() => setOpen((value) => !value)}>
        <span className="menu-toggle-bars" aria-hidden="true" />
        <span className="sr-only">{open ? "Close menu" : "Open menu"}</span>
      </button>

      <div id="mobile-menu" className="mobile-menu" hidden={!open}>
        <nav aria-label="Mobile navigation">
          <Link href="/" onClick={close} aria-current={isCurrent("/") ? "page" : undefined}>Home</Link>
          <Link href="/#journey" onClick={close}>Your journey</Link>
          <JourneyMenu onNavigate={close} />
          {links.map((link) => <Link key={link.href} href={link.href} onClick={close} aria-current={isCurrent(link.href) ? "page" : undefined}>{link.label}</Link>)}
          {!onBooking && <Link className="button primary" href={BOOKING_CTA.href} onClick={close}>{BOOKING_CTA.label}</Link>}
        </nav>
      </div>
    </header>
  );
}
