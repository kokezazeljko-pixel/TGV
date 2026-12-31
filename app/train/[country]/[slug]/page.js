import { notFound, permanentRedirect } from "next/navigation";
import TrainPageBody from "@/components/TrainPageBody";
import { getServerClient, isConfigured } from "@/lib/supabase";
import { COUNTRIES, TP, parseTrainSlug, typeSlug, trainPageHref, shortName, pageMeta } from "@/lib/trainpage";
import { stationLinks } from "@/lib/stations-server";
import { rpcStrict } from "@/lib/rpc";
import { googleTrain, NOT_IN_GOOGLE } from "@/lib/google";

// One lasting page per train number, for search engines ("ICE 597 delay", "TGV 8702 retard").
// Rendered on each visit (no ISR cache): with ~9,000 train pages and search engines crawling them, cached pages
// used up Vercel's free ISR writes (200,000 a month) within days (4.11.2026). A render costs one function call
// and two small database calls; today's delay is loaded in the browser (TrainLive), so it is always current.
// The text is English (like the rest of the site) and follows the language the visitor picks;
// the title also carries the search words of the train's country ("Verspätung heute").
export const dynamic = "force-dynamic";

async function load(country, slug) {
  if (!isConfigured || !COUNTRIES.includes(country)) return null;
  const p = parseTrainSlug(slug);
  if (!p) return null;
  const sb = getServerClient();
  const info = await rpcStrict(sb, "train_page_info", { p_country: country, p_number: p.number }); // a failed call is a 5xx, not "Not found"
  const row = (info || []).find((r) => typeSlug(r.type) === p.type);
  if (!row) return stopped(sb, country, p, info || []);
  const { data: week } = await sb.rpc("train_week_summary", { p_country: country, p_type: row.type, p_number: p.number });
  const links = await stationLinks(country, row.stops || []); // stations that have their own page
  // a number that stopped running while the same departure goes on under another number (ICE 1254 → ICE 224, 17.11.2026)
  const { data: successor } = await sb.rpc("train_successor", { p_country: country, p_type: row.type, p_number: p.number });
  return { ...row, number: p.number, country, week: (week || [])[0] || null, links, successor: successor || null };
}

// A train that did not run in the last 7 days (10.12.2026): before, its page was simply a 404, so pages Google had
// already indexed disappeared each time a train paused or changed (303 such 404s in Search Console, mostly trains that
// stopped, ran only some weeks, or changed type like Alvia 2135 → Intercity 2135 in Spain). Now:
// - same number and route under another type that runs now → permanent redirect to that page
// - the same departure under a new number (train_successor) → permanent redirect to the new number
// - ran in the last 30 days → the page stays and says since when it has not run
// - otherwise → 404, the right answer for a train that is gone
async function stopped(sb, country, p, info) {
  const old = (await rpcStrict(sb, "train_page_archive", { p_country: country, p_number: p.number }) || []);
  const mine = old.find((r) => typeSlug(r.type) === p.type);
  const same = (r) => mine && r.origin === mine.origin && r.destination === mine.destination;
  const now = info.find(same) || (!mine && info.length === 1 ? info[0] : null);
  if (now) permanentRedirect(trainPageHref(country, now.type, p.number));
  if (!mine) {
    const other = old.length === 1 ? old[0] : null; // the only type this number ran as lately
    if (other) permanentRedirect(trainPageHref(country, other.type, p.number));
    return null;
  }
  const { data: successor } = await sb.rpc("train_successor", { p_country: country, p_type: mine.type, p_number: p.number });
  if (successor) permanentRedirect(trainPageHref(country, successor.type, successor.number));
  return { ...mine, stops: [], number: p.number, country, week: null, links: {}, successor: null, stopped: mine.last_day };
}

export async function generateMetadata({ params }) {
  const { country, slug } = await params;
  const tr = await load(country, slug);
  if (!tr) return { title: "Train not found", robots: { index: false } };
  const n = `${tr.type} ${tr.number}`, r = `${shortName(tr.origin)} – ${shortName(tr.destination)}`;
  const { title, description } = pageMeta(TP, country, { n, r });
  const url = trainPageHref(country, tr.type, tr.number);
  const robots = googleTrain(country, tr.number) ? {} : { robots: NOT_IN_GOOGLE };
  return { title, description, ...robots, alternates: { canonical: url }, openGraph: { title, description, url, type: "website" } };
}

export default async function TrainNumberPage({ params }) {
  const { country, slug } = await params;
  const tr = await load(country, slug);
  if (!tr) notFound();
  return <TrainPageBody tr={tr} />;
}
