import { SITE_URL } from "@/lib/site";
import { getServerClient, isConfigured } from "@/lib/supabase";
import { trainPageHref } from "@/lib/trainpage";
import { routePageHref } from "@/lib/routepage";
import { routeAddresses } from "@/lib/routes-server";
import { stationPageHref } from "@/lib/stationpage";
import { stationAddresses } from "@/lib/stations-server";

// Sitemap for search engines: /sitemap.xml
// The day pages (/voz/…) are left out on purpose: each one exists only for its travel day.
// Instead every train number has a lasting page (/train/<country>/<type>-<number>), listed here.
// So has every route of our trains (/route/<country>/<from>--<to>) and every busy station (/station/<country>/<name>).
// Rebuilt once a day (one Vercel "ISR write").
export const revalidate = 86400;
// Countries without live data yet (Portugal: timetable only) stay out: their pages still work, but search engines
// see them as thin and spend their time better on the others.
const NO_LIVE = new Set(["pt"]);

async function trainPages() {
  if (!isConfigured) return [];
  // the database sends at most 1000 rows per request: read the list in pages
  const sb = getServerClient(), data = [];
  for (let from = 0; from < 50000; from += 1000) {
    const { data: part, error } = await sb.rpc("train_page_list").range(from, from + 999);
    if (error || !part) break;
    data.push(...part);
    if (part.length < 1000) break;
  }
  return data.filter((r) => !NO_LIVE.has(r.country)).map((r) => ({ url: `${SITE_URL}${trainPageHref(r.country, r.type, r.number)}`, lastModified: new Date(r.last_day + "T12:00:00Z"), changeFrequency: "daily", priority: 0.6 }));
}

export default async function sitemap() {
  return [
    { url: `${SITE_URL}/`, lastModified: new Date(), changeFrequency: "always", priority: 1 },
    { url: `${SITE_URL}/rekordi`, lastModified: new Date(), changeFrequency: "daily", priority: 0.7 },
    { url: `${SITE_URL}/report/2026-11`, lastModified: new Date("2026-12-01"), changeFrequency: "monthly", priority: 0.8 },
    { url: `${SITE_URL}/privacy`, lastModified: new Date("2026-10-03"), changeFrequency: "yearly", priority: 0.3 },
    ...(await trainPages()),
    ...(await routeAddresses()).filter((r) => !NO_LIVE.has(r.country)).map((r) => ({ url: `${SITE_URL}${routePageHref(r.country, r.origin, r.destination)}`, lastModified: new Date(r.last_day + "T12:00:00Z"), changeFrequency: "daily", priority: 0.6 })),
    ...(await stationAddresses()).filter((r) => !NO_LIVE.has(r.country)).map((r) => ({ url: `${SITE_URL}${stationPageHref(r.country, r.name)}`, lastModified: new Date(r.last_day + "T12:00:00Z"), changeFrequency: "daily", priority: 0.7 })),
  ];
}
