// Does the map draw a train along the line it really takes, through the towns it passes? (31.12.2026)
// ingest/check-maps.mjs only asked whether there is track between two stops. On 30.12.2026 that was true for every train,
// and still ~230 trips a day were drawn along another line: Wien – St. Pölten over the old line instead of Tullnerfeld,
// Leipzig – Dresden past Riesa, Kraków – Wien through Germany. This check uses the map's own code (lib/geo.js), on every
// country map and the map of Europe, and compares trains with each other: between A and B, another train that takes about
// the same time (a few minutes more for its stops) and calls at C on the way shows that the line runs through C.
import { register } from "node:module";
register("./alias-hooks.mjs", import.meta.url);
const { getGeo } = await import("../../lib/geo.js");

// Two lines, about equally fast, or trains sent another way: looked at by hand, the map is right
const KNOWN = new Set([
  "Lille Flandres|Paris Gare du Nord", // the high-speed line passes 10 km from Arras; some TGV leave it to call there
  "Basel SBB|Zürich HB", // non-stop in 53 min via Olten; the IR with calls goes via Frick and Brugg
  "Duisburg Hbf|Recklinghausen Hbf", // via Gelsenkirchen; others via Oberhausen, 4 km away
  "Berlin Südkreuz|Dresden-Neustadt", "Berlin Südkreuz|Elsterwerda", // the straight line; the IC with a call at the airport goes round
  "Berlin Hbf|Braunschweig Hbf", // normally via Stendal; the slow ones (131 min) are sent via Magdeburg during works
].map((k) => k.split("|").sort().join("|")));

const toMin = (s, leave) => { const [h, m] = String((leave ? s.dep || s.arr : s.arr || s.dep) || s.time || "").split(":").map(Number); return Number.isFinite(h) && Number.isFinite(m) ? h * 60 + m : null; };
const kmBetween = (a, b) => Math.hypot((a.lon - b.lon) * Math.cos((((a.lat + b.lat) / 2) * Math.PI) / 180), a.lat - b.lat) * 111.2;
const segKm = (p, pts) => { // distance from a point to a drawn line, in map units
  let best = Infinity;
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1], dx = pts[i][0] - ax, dy = pts[i][1] - ay;
    const t = Math.max(0, Math.min(1, ((p.x - ax) * dx + (p.y - ay) * dy) / (dx * dx + dy * dy || 1e-9)));
    best = Math.min(best, Math.hypot(p.x - ax - t * dx, p.y - ay - t * dy));
  }
  return best;
};

// trains: rows with country, type, number, stops. Returns { wrong: [...], far: [...] } for each map in `maps`
export function corridors(trains, maps) {
  const hops = new Map(), via = new Map();
  for (const t of trains) {
    const st = (t.stops || []).filter((s) => Number.isFinite(s.lat) && Number.isFinite(s.lon) && s.lat && toMin(s) != null);
    const id = st.map((s) => `${s.name}|${s.lat.toFixed(2)}|${s.lon.toFixed(2)}`), at = st.map((s) => toMin(s)), from = st.map((s) => toMin(s, true)), train = `${t.type} ${t.number || ""}`.trim();
    const mins = (i, j) => (at[j] - from[i] + 2880) % 1440; // from departure to arrival: the EC waits 8 min in Breda (2.1.2027)
    for (let i = 1; i < st.length; i++) {
      const k = `${t.country}#${id[i - 1]}#${id[i]}`, h = hops.get(k), m = mins(i - 1, i);
      if (h) { h.n++; h.min = Math.min(h.min, m); } else hops.set(k, { c: t.country, a: st[i - 1], b: st[i], ab: `${id[i - 1]}#${id[i]}`, n: 1, min: m, train });
    }
    for (let i = 0; i < st.length; i++) for (let j = i + 2; j < st.length && j < i + 25; j++) {
      const k = `${id[i]}#${id[j]}`, l = via.get(k) || via.set(k, []).get(k);
      if (l.length < 60) l.push({ min: mins(i, j), mid: st.slice(i + 1, j), train });
    }
  }
  const wrong = [], far = [];
  for (const map of maps) {
    const geo = getGeo(map);
    for (const h of hops.values()) {
      if (map !== "all" && h.c !== map) continue;
      const P = geo.stopNode(h.a), Q = geo.stopNode(h.b), direct = kmBetween(h.a, h.b);
      if (!P || !Q || direct < 8) continue;
      const line = geo.pathBetween(h.a, h.b), straight = Math.hypot(P.x - Q.x, P.y - Q.y), unit = straight / direct; // map units per km here
      let len = 0;
      for (let i = 1; i < line.length; i++) len += Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]);
      const hop = `${h.a.name} → ${h.b.name}`, base = { map, c: h.c, hop, train: h.train, n: h.n };
      if (len / unit > 2.2 * direct + 15) far.push({ ...base, km: Math.round(len / unit), direct: Math.round(direct) });
      if (KNOWN.has([h.a.name, h.b.name].sort().join("|"))) continue;
      // the train most like this one that calls somewhere on the way (2 minutes per call)
      let twin = null, diff = 3 + 0.12 * h.min;
      for (const v of via.get(h.ab) || []) { const e = Math.abs(v.min - 2 * v.mid.length - h.min); if (e <= diff) { diff = e; twin = v; } }
      if (!twin) continue;
      const missed = [];
      for (const s of twin.mid) {
        const p = geo.stopNode(s);
        const off = p ? segKm(p, line) / unit : 0;
        if (off > Math.max(3.5, direct * 0.03)) missed.push([s.name, Math.round(off)]);
      }
      if (missed.length) wrong.push({ ...base, min: h.min, missed, twin: twin.train, twinMin: twin.min });
    }
  }
  return { wrong, far };
}
