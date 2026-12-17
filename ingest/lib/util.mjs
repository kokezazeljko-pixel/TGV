// Pomoćne funkcije: vreme u Parizu, prepoznavanje vrste voza, Supabase REST.

export const TZ = "Europe/Paris";

// Datum u Parizu kao "YYYY-MM-DD", uz pomeraj u danima
export function parisDate(offsetDays = 0, now = new Date()) {
  const d = new Date(now.getTime() + offsetDays * 86400000);
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}

// Razlika između pariskog i UTC vremena u minutima za dati trenutak
function tzOffsetMin(utcMs) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", { timeZone: TZ, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" })
      .formatToParts(new Date(utcMs)).map((p) => [p.type, p.value]),
  );
  const asUtc = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute, +parts.second);
  return Math.round((asUtc - utcMs) / 60000);
}

// "2026-10-03" + "25:10:00" (GTFS dozvoljava sate preko 24) -> Unix sekunde
export function gtfsToEpoch(dateStr, hms) {
  const [y, m, d] = dateStr.split("-").map(Number);
  const [h, mi, s = 0] = hms.split(":").map(Number);
  const guess = Date.UTC(y, m - 1, d, h, mi, s);
  let off = tzOffsetMin(guess);
  off = tzOffsetMin(guess - off * 60000);
  return Math.round((guess - off * 60000) / 1000);
}

export const hhmm = (hms) => {
  if (!hms) return null;
  const [h, m] = hms.split(":").map(Number);
  return `${String(h % 24).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
};

// Vrsta voza na osnovu teksta iz GTFS-a (stop_id kod SNCF-a sadrži naziv proizvoda,
// npr. "StopPoint:OCETGV INOUI-87686006")
export function detectType(...texts) {
  const s = texts.filter(Boolean).join(" ").toUpperCase();
  if (/OUIGO/.test(s)) return "OUIGO";
  if (/LYRIA/.test(s)) return "TGV Lyria";
  if (/INOUI/.test(s)) return "TGV INOUI";
  if (/EUROSTAR|THALYS/.test(s)) return "Eurostar";
  if (/\bICE\b/.test(s)) return "ICE";
  if (/\bTGV\b/.test(s)) return "TGV INOUI";
  if (/INTERCIT.*NUIT/.test(s)) return "Night train"; // "OCEINTERCITES de nuit": Paris – Nice, Briançon, Rodez, Latour-de-Carol, Cerbère, Tarbes
  if (/INTERCIT/.test(s)) return "Intercités";
  if (/\bTER\b/.test(s)) return "TER";
  return "Ostalo";
}

// Švajcarska: vrsta voza iz kategorije linije (route_desc, npr. "IC", "IR", "EC", "TGV").
// Vraća null za sve što nije međugradski voz (S-Bahn, RE, tramvaj, autobus, brod…).
const SWISS_CATS = {
  IC: "IC", ICN: "IC", IR: "IR", IRE: "IR", EC: "EC", ICE: "ICE", TGV: "TGV Lyria",
  RJ: "Railjet", RJX: "Railjet", EN: "Night train", NJ: "Night train", PE: "Panorama",
};
export function detectSwissType(route = {}) {
  const desc = (route.route_desc || "").trim().toUpperCase();
  if (SWISS_CATS[desc]) return SWISS_CATS[desc];
  const short = ((route.route_short_name || "").match(/^[A-Za-z]+/) || [""])[0].toUpperCase();
  return SWISS_CATS[short] || null;
}

// Najnoviji švajcarski GTFS sa opentransportdata.swiss. Svaki godišnji red vožnje ima stalni link
// ".../dataset/timetable-GODINA-gtfs2020/permalink" koji vodi na najnoviji zip. Godišnji red vožnje
// važi od sredine decembra, pa posle 10. decembra prvo probamo sledeću godinu.
export async function latestSwissGtfsUrl(todayIso) {
  const [y, m, d] = todayIso.split("-").map(Number);
  // Novi švajcarski red vožnje važi od druge nedelje u decembru (2026: 13.12.); paket za iduću godinu
  // nema vozove pre tog dana, pa ga uzimamo prvog tek od tog dana (ranije: od 10.12., i 11–12.12. ostajao je prazan dan).
  const sundays = [...Array(14)].map((_, i) => i + 1).filter((day) => new Date(Date.UTC(y, 11, day)).getUTCDay() === 0);
  const years = m === 12 && d >= sundays[1] ? [y + 1, y] : [y, y + 1];
  const headers = { "User-Agent": "train-punctuality-ingest/1.0" };
  const tried = [];
  for (const year of years) {
    const permalink = `https://data.opentransportdata.swiss/dataset/timetable-${year}-gtfs2020/permalink`;
    try {
      const res = await fetch(permalink, { headers: { ...headers, Range: "bytes=0-3" } });
      // čitamo samo prvih par bajtova (ako server ignoriše Range, ne skidamo ceo fajl dvaput)
      const reader = res.body.getReader();
      const { value } = await reader.read();
      await reader.cancel().catch(() => {});
      const head = Buffer.from(value || []);
      tried.push(`${permalink} → ${res.status}`);
      if (res.ok && head[0] === 0x50 && head[1] === 0x4b) return res.url; // "PK" = zip fajl
    } catch (e) { tried.push(`${permalink} → ${e.message}`); }
  }
  for (const year of years) {
    const api = `https://data.opentransportdata.swiss/api/3/action/package_show?id=timetable-${year}-gtfs2020`;
    try {
      const res = await fetch(api, { headers });
      tried.push(`${api} → ${res.status}`);
      if (!res.ok) continue;
      const json = await res.json();
      const zips = (json.result?.resources || []).filter((r) => /\.zip(\?|$)/i.test(r.url || "") || /zip/i.test(r.format || ""));
      if (!zips.length) continue;
      zips.sort((a, b) => String(b.created || b.name).localeCompare(String(a.created || a.name)));
      return zips[0].url;
    } catch (e) { tried.push(`${api} → ${e.message}`); }
  }
  throw new Error("Nije pronađen švajcarski GTFS na opentransportdata.swiss. Pokušano:\n  " + tried.join("\n  "));
}

export function productFromStopId(stopId = "") {
  const m = stopId.match(/OCE(.+?)-\d+$/);
  return m ? m[1] : "";
}

export function env(name, fallback) {
  const v = process.env[name];
  if (v == null || v === "") {
    if (fallback !== undefined) return fallback;
    throw new Error(`Nedostaje promenljiva okruženja ${name}. Pogledaj README.md, korak 4.`);
  }
  return v;
}

// Mali klijent za Supabase REST API (PostgREST) sa service ključem
export function supabaseRest() {
  const base = env("SUPABASE_URL").replace(/\/$/, "") + "/rest/v1";
  const key = env("SUPABASE_SERVICE_ROLE_KEY");
  const headers = { apikey: key, "Content-Type": "application/json" };
  if (key.startsWith("eyJ")) headers.Authorization = `Bearer ${key}`;

  async function call(method, path, body, extra = {}) {
    const res = await fetch(base + path, { method, headers: { ...headers, ...extra }, body: body ? JSON.stringify(body) : undefined });
    if (!res.ok) throw new Error(`Supabase ${method} ${path} -> ${res.status}: ${await res.text()}`);
    const text = await res.text();
    return text ? JSON.parse(text) : null;
  }
  return {
    upsert: (table, rows) => call("POST", `/${table}?on_conflict=id`, rows, { Prefer: "resolution=merge-duplicates,return=minimal" }),
    select: (table, query) => call("GET", `/${table}?${query}`),
    del: (table, query) => call("DELETE", `/${table}?${query}`, null, { Prefer: "return=minimal" }),
    rpc: (fn, args) => call("POST", `/rpc/${fn}`, args),
  };
}

export async function download(url, headers = {}) {
  const res = await fetch(url, { headers: { "User-Agent": "train-punctuality-ingest/1.0", ...headers } });
  if (!res.ok) throw new Error(`Preuzimanje ${url} nije uspelo: ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

export const chunks = (arr, n) => Array.from({ length: Math.ceil(arr.length / n) }, (_, i) => arr.slice(i * n, i * n + n));

// Platform ("peron") of a stop. From stops.txt platform_code (Switzerland, Belgium), or from the
// stop_id itself: Belgium "gs:nmbssncb:8814001_14" -> "14", old Swiss style "8503000:0:7" -> "7".
// Only short track labels count ("7", "13AB", "4A"); "BUS", "TE BEPAL" and the like are not platforms.
const PLATFORM = /^(\d{1,3}[A-Z]{0,2}|[A-Z]\d{0,2})$/;
export function platformOf(stopId = "", code = "") {
  const c = String(code || "").trim().toUpperCase().replace(/\s+/g, "");
  if (c && PLATFORM.test(c)) return c;
  const m = String(stopId).match(/^gs:nmbssncb:\d{7}_(\w+)$/) || String(stopId).match(/^\d{7}:0:(\w+)$/);
  return m && PLATFORM.test(m[1].toUpperCase()) ? m[1].toUpperCase() : null;
}
