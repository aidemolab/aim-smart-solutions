import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

export const dynamic = "force-static";

// Every crawler may read the whole site. OAI-SearchBot (ChatGPT search) is named on its own so
// the permission is explicit (decision of 2026-12-15). GPTBot (model training) is deliberately
// not mentioned: that is undecided, so it simply follows the "*" rule as before.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: "*", allow: "/" },
      { userAgent: "OAI-SearchBot", allow: "/" },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
