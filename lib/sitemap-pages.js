// The addresses in the sitemaps: app/sitemap.js (everything, for every search engine), app/google-pages.xml (only the pages
// Google may show, lib/google.js) and app/google-recheck.xml (the ones it should load again and drop).
import { SITE_URL } from "./site";
import { getServerClient, isConfigured } from "./supabase";
import { trainPageHref } from "./trainpage";
import { routePageHref } from "./routepage";
import { routeAddresses } from "./routes-server";
import { stationPageHref } from "./stationpage";
import { stationAddresses } from "./stations-server";
import { googleTrain, googleRoute } from "./google";

// Countries without live data yet (Portugal: timetable only) stay out: their pages still work, but search engines
// see them as thin and spend their time better on the others.
const NO_LIVE = new Set(["pt"]);
// A page's date is the Monday of the week it last ran, not the day itself (3.12.2026): with the day, every train that
// runs looked changed each day, so Google and Bing loaded all ~8,000 train pages again every day (about 9,000 server
// renders a day, most of the Vercel Active CPU). The 7-day figures on a page change slowly, so once a week is enough.
const weekOf = (day) => { const d = new Date(day + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); return d; };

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
  return data.filter((r) => !NO_LIVE.has(r.country)).map((r) => ({ url: `${SITE_URL}${trainPageHref(r.country, r.type, r.number)}`, lastModified: weekOf(r.last_day), changeFrequency: "weekly", priority: 0.6, google: googleTrain(r.country, r.number) }));
}

// Each entry also says whether Google may show the page (google)
export async function sitemapPages() {
  const fixed = [
    { url: `${SITE_URL}/`, lastModified: new Date(), changeFrequency: "always", priority: 1 },
    { url: `${SITE_URL}/rekordi`, lastModified: new Date(), changeFrequency: "daily", priority: 0.7 },
    { url: `${SITE_URL}/report/2026-12`, lastModified: new Date("2027-01-01"), changeFrequency: "monthly", priority: 0.8 },
    { url: `${SITE_URL}/report/2026-11`, lastModified: new Date("2026-12-01"), changeFrequency: "monthly", priority: 0.8 },
    { url: `${SITE_URL}/train-punctuality-europe`, lastModified: new Date("2027-01-01"), changeFrequency: "monthly", priority: 0.8 },
    { url: `${SITE_URL}/puenktlichkeit-zuege-europa`, lastModified: new Date("2027-01-01"), changeFrequency: "monthly", priority: 0.8 },
    { url: `${SITE_URL}/ponctualite-trains-europe`, lastModified: new Date("2027-01-01"), changeFrequency: "monthly", priority: 0.8 },
    ...["/train-delay-compensation", "/verspaetung-entschaedigung-bahn", "/attestation-retard-train", "/geld-terug-bij-vertraging-trein", "/justificante-retraso-tren"].map((p) => ({ url: `${SITE_URL}${p}`, lastModified: new Date("2026-12-13"), changeFrequency: "monthly", priority: 0.8 })),
    { url: `${SITE_URL}/privacy`, lastModified: new Date("2026-10-03"), changeFrequency: "yearly", priority: 0.3 },
  ];
  return [
    ...fixed.map((p) => ({ ...p, google: true })),
    ...(await trainPages()),
    ...(await routeAddresses()).filter((r) => !NO_LIVE.has(r.country)).map((r) => ({ url: `${SITE_URL}${routePageHref(r.country, r.origin, r.destination)}`, lastModified: weekOf(r.last_day), changeFrequency: "weekly", priority: 0.6, google: googleRoute(r.country, routePageHref(r.country, r.origin, r.destination).split("/").pop()) })),
    ...(await stationAddresses()).filter((r) => !NO_LIVE.has(r.country)).map((r) => ({ url: `${SITE_URL}${stationPageHref(r.country, r.name)}`, lastModified: weekOf(r.last_day), changeFrequency: "weekly", priority: 0.7, google: true })),
  ];
}

const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
export const sitemapXml = (pages) => new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${pages
  .map((p) => `<url><loc>${esc(p.url)}</loc><lastmod>${p.lastModified.toISOString()}</lastmod></url>`).join("\n")}\n</urlset>\n`, { headers: { "Content-Type": "application/xml" } });
