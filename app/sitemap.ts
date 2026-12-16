import type { MetadataRoute } from "next";
import { SITE_URL, pillars } from "@/lib/site";
import { services } from "./services/data";
import { journeySteps } from "@/lib/journey";

export const dynamic = "force-static";

export default function sitemap(): MetadataRoute.Sitemap {
  const paths = [
    "/", ...journeySteps.map((s) => `/journey/${s.slug}/`), "/services/", ...pillars.map((p) => `/services/${p.id}/`), ...services.map((s) => `/services/${s.slug}/`),
    "/about/", "/contact/", "/book-appointment/", "/business-enquiry/", "/instant-quote/", "/privacy/", "/terms/",
  ];
  return paths.map((path) => ({
    url: `${SITE_URL}${path}`,
    changeFrequency: "monthly",
    priority: path === "/" ? 1 : path.startsWith("/services") || path.startsWith("/journey") || path === "/book-appointment/" ? 0.8 : 0.6,
  }));
}
