// Denmark: one train's SIRI times -> one row for apply_rt_delays. Pure code, tested in ingest/test/run.mjs.
// row:  dk_rt_rows() = { id, service_date, stops: [[seq, id, arr, dep, delay, skipped, pf, st], …],
//       live: { uic: [minutes late at arrival | null, … at departure | null, cancelled here, platform | null] } }
//       de: { station name: [minutes late, skipped] } from the same train in our German data, or null }
// Times from the feed are only used as minutes late. South of the border the German data come first (DSB does not know
// the delay there); its 0 can also mean "not known yet", so then, and at stations nobody names, the last delay is kept.
export const uic = (id) => String(id ?? "").replace(/^0+/, "");
export const plainName = (n) => String(n ?? "").replace(/\s*\(.*\)$/, "").trim();
const toMin = (t) => { const [h, m] = String(t).split(":").map(Number); return h * 60 + m; };

export function dkUpdate(row, today, nowMin) {
  const stops = row.stops || [], live = row.live || {}, de = row.de || {}, names = row.names || [];
  let carry = 0, any = false;
  const d = stops.map(([, id, , , , , pf], i) => {
    const c = live[uic(id)];
    const g = uic(id).startsWith("86") ? null : de[plainName(names[i])];
    if (!c && !g) return [carry, false, null, null];
    any = true;
    let v = c ? (i === stops.length - 1 ? c[0] ?? c[1] : c[1] ?? c[0]) : null;
    if (g?.[0] > 0) v = g[0];
    if (v != null) carry = Math.max(0, Math.round(v));
    const p = c?.[3] || null;
    // the first platform we hear is the planned one (pf); a different one later is a change (apf)
    return [carry, !!(c?.[2] || g?.[1]), pf && p && p !== pf ? p : null, !pf && p ? p : null];
  });
  if (!any) return null;
  const cancelled = d.filter((x) => !x[1]).length < 2;
  // the delay now: at the first stop still served and not yet reached, else at the last one served
  const shift = row.service_date < today ? 1440 : row.service_date > today ? -1440 : 0;
  let delay = 0, prev = -1, add = 0;
  for (let i = 0; i < stops.length; i++) {
    const t = stops[i][2] || stops[i][3];
    if (!t) continue;
    let m = toMin(t);
    if (prev >= 0 && m + add < prev - 120) add += 1440;
    m += add; prev = m;
    if (d[i][1]) continue;
    delay = d[i][0];
    if (m + delay >= nowMin + shift) break;
  }
  return { id: row.id, delay_min: cancelled ? 0 : delay, cancelled, d };
}
