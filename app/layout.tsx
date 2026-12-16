import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { withBase } from "@/lib/base-path";
import SiteHeader from "./components/SiteHeader";
import SiteFooter from "./components/SiteFooter";
import BackToTop from "./components/BackToTop";
import ScrollToTop from "./components/ScrollToTop";
import "./globals.css";
import "./site.css";
import "./demos.css";

// IBM Plex: Serif for headings, Sans for everything else. The font files live in app/fonts
// (IBM Plex, OFL 1.1, Latin subset from Fontsource 5.3.1), so neither the build nor visitors'
// browsers contact Google.
const plexSans = localFont({
  src: [
    { path: "./fonts/ibm-plex-sans-latin-400-normal.woff2", weight: "400", style: "normal" },
    { path: "./fonts/ibm-plex-sans-latin-500-normal.woff2", weight: "500", style: "normal" },
    { path: "./fonts/ibm-plex-sans-latin-600-normal.woff2", weight: "600", style: "normal" },
    { path: "./fonts/ibm-plex-sans-latin-700-normal.woff2", weight: "700", style: "normal" },
  ],
  variable: "--font-sans",
  display: "swap",
});
const plexSerif = localFont({
  src: [
    { path: "./fonts/ibm-plex-serif-latin-400-normal.woff2", weight: "400", style: "normal" },
    { path: "./fonts/ibm-plex-serif-latin-500-normal.woff2", weight: "500", style: "normal" },
    { path: "./fonts/ibm-plex-serif-latin-600-normal.woff2", weight: "600", style: "normal" },
  ],
  variable: "--font-serif",
  display: "swap",
});

const description = "Win more customers with AI for solo traders and small businesses: never miss a call or a lead, get found online and cut the admin. Built for you, taught to you.";

export const metadata: Metadata = {
  metadataBase: new URL("https://aimsmartsolutions.tech"),
  title: { default: "AI for Small Businesses: Win More Customers | AIM Smart Solutions", template: "%s | AIM Smart Solutions" },
  description,
  openGraph: { siteName: "AIM Smart Solutions", title: "AIM Smart Solutions", description, type: "website", locale: "en_GB", images: [{ url: "/og-v3.png", width: 1200, height: 630, alt: "AIM Smart Solutions: AI that grows your business. Built for you. Taught to you." }] },
  twitter: { card: "summary_large_image", title: "AIM Smart Solutions", description, images: ["/og-v3.png"] },
  icons: {
    icon: [
      { url: withBase("/favicon.ico"), sizes: "any" },
      { url: withBase("/icon-32.png"), sizes: "32x32", type: "image/png" },
    ],
    shortcut: withBase("/favicon.ico"),
    apple: { url: withBase("/apple-touch-icon.png"), sizes: "180x180", type: "image/png" },
  },
};

export const viewport: Viewport = { themeColor: "#0B1F33" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    // data-scroll-behavior: Next.js turns off the smooth scrolling in globals.css during page changes,
    // so every new page opens at the very top instead of under the sticky header.
    <html lang="en-GB" data-scroll-behavior="smooth" className={`${plexSans.variable} ${plexSerif.variable}`}>
      <body>
        <a className="skip-link" href="#main">Skip to main content</a>
        <SiteHeader />
        {children}
        <SiteFooter />
        <BackToTop />
        <ScrollToTop />
      </body>
    </html>
  );
}
