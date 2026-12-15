import type { Metadata } from "next";
import { readSettings } from "../../supabase/functions/_shared/prospect-finder/settings.ts";
import ProspectFinderApp from "./ProspectFinderApp";
import "./prospect-finder.css";

// Prospect Finder (Stage 3): hidden from the public. Not in the navigation, not in the sitemap,
// not linked from any page, and noindex, nofollow.
//
// Feature switch, off by default: this file is only a page when NEXT_PUBLIC_PROSPECT_FINDER is
// exactly "on" at build time (next.config.ts adds the ".pf.tsx" page extension). With the switch
// off, /prospect-finder/ is not built at all and none of its code or sample data ships.
const settings = readSettings({
  PROSPECT_FINDER: process.env.NEXT_PUBLIC_PROSPECT_FINDER,
  PROSPECT_FINDER_REGION: process.env.NEXT_PUBLIC_PROSPECT_FINDER_REGION,
});

export const metadata: Metadata = {
  title: "Prospect Finder (private preview)",
  description: "A private preview for AIM Smart Solutions' founding clients. Not available to the public.",
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
};

export default function ProspectFinderPage() {
  return <ProspectFinderApp settings={settings} />;
}
