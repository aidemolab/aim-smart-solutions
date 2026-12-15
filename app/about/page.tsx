import type { Metadata } from "next";
import { withBase } from "@/lib/base-path";
import { BookingButton, CtaBand, HowWeWork } from "../components/Blocks";

const description = "AIM Smart Solutions builds AI for solo traders and small businesses, then teaches them to use it. Founded by Alaa Mostafa (PhD, Semiconductor Physics).";

export const metadata: Metadata = {
  alternates: { canonical: "/about/" },
  title: "About AIM and Founder Alaa Mostafa",
  description,
  openGraph: { title: "About AIM and Founder Alaa Mostafa | AIM Smart Solutions", description, images: [{ url: "/og-v3.png", width: 1200, height: 630, alt: "AIM Smart Solutions" }] },
  twitter: { card: "summary_large_image", title: "About AIM and Founder Alaa Mostafa | AIM Smart Solutions", description, images: ["/og-v3.png"] },
};

export default function About() {
  return (
    <main id="main" className="services-main">
      <section className="services-hero">
        <h1>We build AI for small businesses. Then we teach them to use it.</h1>
        <p>AIM Smart Solutions helps solo traders and small businesses win more customers, save time, make better decisions and train their teams, with AI built around their business and training that makes it stick.</p>
        <BookingButton />
      </section>

      <div className="section"><HowWeWork /></div>

      <section className="about funnel-about">
        <div className="about-photo"><img src={withBase("/alaa-mostafa.webp")} alt="Alaa Mostafa, founder of AIM Smart Solutions" width={760} height={1059} loading="lazy" /></div>
        <div className="about-copy">
          <h2>Alaa Mostafa</h2>
          <p className="role">Founder &amp; Lead Trainer</p>
          <p>Alaa is a trainer first, with more than 20 years in technology, education and training, and a PhD in Semiconductor Physics. He understands your pain, builds the solution and teaches your team to use it.</p>
        </div>
      </section>

      <CtaBand title="Talk to us" body="Book a free customer growth call to talk through your business and the first improvement worth exploring." />
    </main>
  );
}
