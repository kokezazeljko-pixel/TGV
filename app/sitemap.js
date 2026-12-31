import { sitemapPages } from "@/lib/sitemap-pages";

// Sitemap for search engines: /sitemap.xml
// The day pages (/voz/…) are left out on purpose: each one exists only for its travel day.
// Instead every train number has a lasting page (/train/<country>/<type>-<number>), listed here.
// So has every route of our trains (/route/<country>/<from>--<to>) and every busy station (/station/<country>/<name>).
// Rebuilt once a day (one Vercel "ISR write").
export const revalidate = 86400;
export default async function sitemap() {
  return (await sitemapPages()).map(({ google, ...p }) => p);
}
