// Server side of the route pages: the list of routes (route_list_json: origin → destination of trains, kind "od",
// and pairs of busy stations, kind "pair"), read in one call and kept in the server's memory for an hour
// (lib/listcache.js), so one page view costs one small database call (route_page_info or route_pair_info).
import { cachedList } from "./listcache";
import { routeSlug, placeSlug } from "./routepage";

export const routeList = cachedList("route_list_json", ([country, origin, destination, runs, last_day, kind]) => ({ country, origin, destination, runs, last_day, kind }));

// The route behind an address; a city pair covers every train between the two stations, so it wins over the
// origin → destination route of the same address; when two stations share a short name, the busier one wins
export async function findRoute(country, slug) {
  const rows = (await routeList()).filter((r) => r.country === country && routeSlug(r.origin, r.destination) === slug);
  return rows.sort((a, b) => (b.kind === "pair") - (a.kind === "pair") || b.runs - a.runs)[0] || null;
}

// Distinct addresses for the sitemap (the busier route of two with the same address)
export async function routeAddresses() {
  const best = new Map();
  for (const r of await routeList()) {
    const k = r.country + "/" + routeSlug(r.origin, r.destination);
    if (!best.has(k) || best.get(k).runs < r.runs) best.set(k, r);
  }
  return [...best.values()];
}

// Routes that ran on 3+ days in the last 30 days (route_archive_json), for an address whose route has no trains
// in the current window: its page stays and says since when no train ran, instead of a 404 (13.12.2026)
export const routeArchive = cachedList("route_archive_json", ([country, origin, destination, last_day]) => ({ country, origin, destination, last_day }));
export async function findArchivedRoute(country, slug) {
  const rows = (await routeArchive()).filter((r) => r.country === country && routeSlug(r.origin, r.destination) === slug);
  return rows.sort((a, b) => (a.last_day < b.last_day) - (a.last_day > b.last_day))[0] || null;
}

// An old address whose stations changed name or whose trains now start or end at another station of the same
// city (Frankfurt (M) Flughafen Regionalbf → Frankfurt (Main) Hbf): the busiest current route between the same
// two places. A place is the first word of the station's address part ("st-gallen", "bad-kleinen": two words).
const GENERIC = new Set(["st", "saint", "sankt", "san", "santa", "sint", "bad", "den", "la", "le", "les", "l", "s", "di", "de"]);
const placeKey = (part) => {
  const w = part.split("-").filter(Boolean);
  const k = GENERIC.has(w[0]) && w[1] ? `${w[0]}-${w[1]}` : w[0];
  return k && k.length >= 3 ? k : null;
};
const inPlace = (name, key) => { const s = placeSlug(name); return s === key || s.startsWith(key + "-"); };
export async function findSimilarRoute(country, slug) {
  const [a, b] = slug.split("--");
  const ka = placeKey(a || ""), kb = placeKey(b || "");
  if (!ka || !kb || ka === kb) return null;
  const rows = (await routeList()).filter((r) => r.country === country && routeSlug(r.origin, r.destination) !== slug && inPlace(r.origin, ka) && inPlace(r.destination, kb));
  return rows.sort((x, y) => y.runs - x.runs)[0] || null;
}
