import { sitemapPages, sitemapXml } from "@/lib/sitemap-pages";

// The pages that left Google on 31.12.2026 (lib/google.js), dated that day, so Google loads them again soon and sees the
// noindex tag. Submitted by hand in Search Console; not in robots.txt, or Bing would load them all again too.
// Remove this file once Google has dropped them.
export const revalidate = 86400;
const CHANGED = new Date("2026-12-31T12:00:00Z");
export async function GET() {
  return sitemapXml((await sitemapPages()).filter((p) => !p.google).map((p) => ({ ...p, lastModified: CHANGED })));
}
