import type { NextConfig } from "next";

// Static export for GitHub Pages: `next build` writes plain HTML/CSS/JS to `out/`.
// There is no server, so the site cannot use API routes, server actions or
// request-time features such as headers() or cookies().

// PAGES_PREVIEW=true builds for https://aidemolab.github.io/aim-smart-solutions/.
// Without it, the build is for the domain root (aimsmartsolutions.tech).
const basePath = process.env.PAGES_PREVIEW === "true" ? "/aim-smart-solutions" : "";

// Prospect Finder feature switch (Stage 3), off by default. Its page is app/prospect-finder/page.pf.tsx,
// which only counts as a page when the switch is exactly "on"; otherwise the route is not built.
const prospectFinderOn = process.env.NEXT_PUBLIC_PROSPECT_FINDER === "on";

const nextConfig: NextConfig = {
  output: "export",
  // Pages serves /about/ as /about/index.html, so every route gets its own folder.
  trailingSlash: true,
  // The image optimiser needs a server.
  images: { unoptimized: true },
  basePath,
  pageExtensions: ["tsx", "ts", "jsx", "js", ...(prospectFinderOn ? ["pf.tsx"] : [])],
  env: { NEXT_PUBLIC_BASE_PATH: basePath },
};

export default nextConfig;
