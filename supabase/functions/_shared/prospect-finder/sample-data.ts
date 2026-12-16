// Sample data for Prospect Finder. Every business, person, address and link here is FICTIONAL.
// Websites use the reserved .example domain, and phone numbers come from Ofcom's ranges kept for
// drama (0161 496 0xxx, 020 7946 0xxx, 0113 496 0xxx, 07700 900xxx), so none can reach a real
// business or person. No real client data is used.
//
// Some pages are deliberately things the guardrails must catch: a LinkedIn page, a private
// individual, personal details, a free webmail address, an unpublished contact and a fact with
// no source link.

import type { RawPage } from "./types.ts";

const GM: RawPage["region"] = ["greater-manchester", "uk"];
const UK: RawPage["region"] = ["uk"];

const site = (slug: string) => `https://${slug}.example/`;
const register = (slug: string) => `https://companies-register.example/company/${slug}`;
const directory = (slug: string) => `https://local-directory.example/listing/${slug}`;

export const SAMPLE_PAGES: RawPage[] = [
  {
    url: site("northgate-lettings"), sourceName: "Northgate Lettings website", sourceType: "business-website", published: true,
    businessKey: "northgate", entityType: "company", region: GM, town: "Bolton",
    facts: [
      { kind: "name", label: "Name", value: "Northgate Lettings Ltd" },
      { kind: "sector", label: "Sector", value: "Letting agent" },
      { kind: "description", label: "About", value: "Lets and manages rental homes across Bolton for private landlords, with repairs arranged through local trades." },
      { kind: "website", label: "Website", value: "northgate-lettings.example" },
      { kind: "business-phone", label: "Office phone", value: "0161 496 0101" },
      { kind: "business-email", label: "Office email", value: "office@northgate-lettings.example" },
      { kind: "director-name", label: "Director", value: "A. Sample" },
    ],
  },
  {
    url: register("northgate-lettings-ltd"), sourceName: "Companies register (sample)", sourceType: "companies-register", published: true,
    businessKey: "northgate", entityType: "company", region: GM, town: "Bolton",
    facts: [{ kind: "company-status", label: "Status", value: "Active" }, { kind: "registered-office", label: "Registered office", value: "Bolton BL1 (sample)" }],
  },
  {
    url: site("irwell-property"), sourceName: "Irwell Property Management website", sourceType: "business-website", published: true,
    businessKey: "irwell", entityType: "company", region: GM, town: "Salford",
    facts: [
      { kind: "name", label: "Name", value: "Irwell Property Management Ltd" },
      { kind: "sector", label: "Sector", value: "Property management" },
      { kind: "services", label: "Services", value: "Block management, rental homes, maintenance and repairs for landlords" },
      { kind: "description", label: "About", value: "Looks after apartment blocks and rental homes in Salford, and needs reliable trades for repairs." },
      { kind: "website", label: "Website", value: "irwell-property.example" },
      { kind: "business-phone", label: "Office phone", value: "0161 496 0202" },
    ],
  },
  {
    url: site("pennine-block"), sourceName: "Pennine Block Management website", sourceType: "business-website", published: true,
    businessKey: "pennine", entityType: "company", region: GM, town: "Rochdale",
    facts: [
      { kind: "name", label: "Name", value: "Pennine Block Management Ltd" },
      { kind: "sector", label: "Sector", value: "Property management" },
      { kind: "description", label: "About", value: "Manages shared buildings for residents' companies in Rochdale." },
      { kind: "business-email", label: "Office email", value: "hello@pennine-block.example" },
    ],
  },
  {
    url: site("hartley-homes"), sourceName: "Hartley Homes Lettings website", sourceType: "business-website", published: true,
    businessKey: "hartley", entityType: "sole-trader", region: GM, town: "Wigan",
    facts: [
      { kind: "name", label: "Name", value: "Hartley Homes Lettings" },
      { kind: "sector", label: "Sector", value: "Letting agent" },
      { kind: "description", label: "About", value: "A small letting agent managing rental homes in Wigan." },
      { kind: "business-phone", label: "Business phone", value: "07700 900123" },
      { kind: "business-email", label: "Email", value: "sample.only@gmail.com" },
      { kind: "personal-name", label: "Owner's name", value: "J. Sample" },
      { kind: "home-address", label: "Home address", value: "1 Sample Street, Wigan" },
    ],
  },
  {
    url: directory("bury-lettings"), sourceName: "Local directory (sample)", sourceType: "business-directory", published: true,
    businessKey: "bury", entityType: "partnership", region: GM, town: "Bury",
    facts: [
      { kind: "name", label: "Name", value: "Bury Lettings & Co" },
      { kind: "sector", label: "Sector", value: "Letting agent" },
      { kind: "business-phone", label: "Phone", value: "0161 496 0303" },
      { kind: "opening-hours", label: "Opening hours", value: "Mon to Fri, 9 to 5", sourceUrl: "" },
    ],
  },
  {
    url: directory("oldham-estates"), sourceName: "Local directory (sample)", sourceType: "business-directory", published: false,
    businessKey: "oldham", entityType: "partnership", region: GM, town: "Oldham",
    facts: [
      { kind: "name", label: "Name", value: "Oldham Estates Partnership" },
      { kind: "sector", label: "Sector", value: "Estate and letting agent" },
      { kind: "business-email", label: "Email (from a data broker, not the business)", value: "contact@oldham-estates.example" },
    ],
  },
  {
    url: "https://www.linkedin.com/company/mersey-lettings-sample", sourceName: "LinkedIn page", sourceType: "social-profile", published: true,
    businessKey: "mersey", entityType: "company", region: GM, town: "Stockport",
    facts: [{ kind: "name", label: "Name", value: "Mersey Lettings & Sales" }, { kind: "sector", label: "Sector", value: "Letting agent" }],
  },
  {
    url: directory("private-landlord"), sourceName: "Local directory (sample)", sourceType: "business-directory", published: true,
    businessKey: "landlord", entityType: "person", region: GM, town: "Bolton",
    facts: [{ kind: "personal-name", label: "Name", value: "A private landlord (sample)" }, { kind: "personal-phone", label: "Mobile", value: "07700 900456" }],
  },
  {
    url: site("croal-valley-care"), sourceName: "Croal Valley Care website", sourceType: "business-website", published: true,
    businessKey: "croal", entityType: "company", region: GM, town: "Bolton",
    facts: [
      { kind: "name", label: "Name", value: "Croal Valley Care Ltd" },
      { kind: "sector", label: "Sector", value: "Care home" },
      { kind: "description", label: "About", value: "A residential care home in Bolton." },
      { kind: "business-phone", label: "Reception", value: "0161 496 0404" },
    ],
  },
  {
    url: site("thames-lettings"), sourceName: "Thames Lettings website", sourceType: "business-website", published: true,
    businessKey: "thames", entityType: "company", region: UK, town: "London",
    facts: [
      { kind: "name", label: "Name", value: "Thames Lettings Ltd" },
      { kind: "sector", label: "Sector", value: "Letting agent" },
      { kind: "description", label: "About", value: "Lets and manages rental homes in south London for landlords." },
      { kind: "website", label: "Website", value: "thames-lettings.example" },
      { kind: "business-phone", label: "Office phone", value: "020 7946 0505" },
    ],
  },
  {
    url: site("aire-valley-pm"), sourceName: "Aire Valley Property Management website", sourceType: "business-website", published: true,
    businessKey: "aire", entityType: "company", region: UK, town: "Leeds",
    facts: [
      { kind: "name", label: "Name", value: "Aire Valley Property Management" },
      { kind: "sector", label: "Sector", value: "Property management" },
      { kind: "services", label: "Services", value: "Rental homes, repairs and maintenance" },
      { kind: "business-email", label: "Office email", value: "enquiries@aire-valley-pm.example" },
    ],
  },
];

// The brief the demo starts with (fictional founding client: a plumbing and heating business).
export const SAMPLE_BRIEF = {
  sector: "letting agents and property managers",
  idealCustomer: "Manage rental homes and need reliable trades for repairs and maintenance.",
  maxResults: 5,
  businessType: "any" as const,
  town: "",
};
