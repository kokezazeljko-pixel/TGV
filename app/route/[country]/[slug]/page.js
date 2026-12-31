import { notFound, permanentRedirect } from "next/navigation";
import RoutePageBody from "@/components/RoutePageBody";
import { getServerClient } from "@/lib/supabase";
import { COUNTRIES, shortName, pageMeta } from "@/lib/trainpage";
import { RP, routePageHref } from "@/lib/routepage";
import { findRoute, findArchivedRoute, findSimilarRoute } from "@/lib/routes-server";
import { stationLinks } from "@/lib/stations-server";
import { rpcStrict } from "@/lib/rpc";
import { googleRoute, NOT_IN_GOOGLE } from "@/lib/google";

// One lasting page per route (origin → destination of our trains, or a pair of busy stations on the way),
// for searches like "Paris Lyon train delay".
// Rendered on each visit (no ISR cache, so no Vercel "ISR writes"); the route list stays an hour in memory.
export const dynamic = "force-dynamic";

async function load(country, slug) {
  if (!COUNTRIES.includes(country)) return null;
  const r = await findRoute(country, slug);
  if (!r) return gone(country, slug);
  const sb = getServerClient();
  const data = r.kind === "pair" // a failed call is a 5xx, not "Not found"
    ? await rpcStrict(sb, "route_pair_info", { p_country: country, p_a: r.origin, p_b: r.destination })
    : await rpcStrict(sb, "route_page_info", { p_country: country, p_origin: r.origin, p_destination: r.destination });
  if (!data) return gone(country, slug);
  const back = await findRoute(country, slug.split("--").reverse().join("--"));
  const links = await stationLinks(country, [data.origin, data.destination]); // stations that have their own page
  return { ...data, back: back ? routePageHref(country, back.origin, back.destination) : null, links };
}

// An address with no trains in the current window (13.12.2026; 97 such route 404s in Search Console):
// - the route ran on 3+ days in the last 30 days → the page stays and says since when no train ran (not indexed)
// - the same two places have a current route under other station names → permanent redirect to it
// - otherwise → 404
async function gone(country, slug) {
  const a = await findArchivedRoute(country, slug);
  if (a) {
    const links = await stationLinks(country, [a.origin, a.destination]);
    return { country, origin: a.origin, destination: a.destination, trains: [], measured: 0, stopped: a.last_day, back: null, links };
  }
  const s = await findSimilarRoute(country, slug);
  if (s) permanentRedirect(routePageHref(country, s.origin, s.destination));
  return null;
}

export async function generateMetadata({ params }) {
  const { country, slug } = await params;
  const r = await load(country, slug);
  if (!r) return { title: "Route not found", robots: { index: false } };
  const v = { o: shortName(r.origin), d: shortName(r.destination) };
  const { title, description } = pageMeta(RP, country, v);
  const url = routePageHref(country, r.origin, r.destination);
  if (r.stopped) return { title, description, robots: { index: false, follow: true } };
  const robots = googleRoute(country, url.split("/").pop()) ? {} : { robots: NOT_IN_GOOGLE };
  return { title, description, ...robots, alternates: { canonical: url }, openGraph: { title, description, url, type: "website" } };
}

export default async function RoutePage({ params }) {
  const { country, slug } = await params;
  const r = await load(country, slug);
  if (!r) notFound();
  return <RoutePageBody r={r} />;
}
