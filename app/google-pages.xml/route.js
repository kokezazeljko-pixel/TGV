import { sitemapPages, sitemapXml } from "@/lib/sitemap-pages";

// The ~2,100 pages Google may show (lib/google.js). Submitted by hand in Search Console, not in robots.txt, so the page
// indexing report there can be read for exactly these pages.
export const revalidate = 86400;
export async function GET() {
  return sitemapXml((await sitemapPages()).filter((p) => p.google));
}
