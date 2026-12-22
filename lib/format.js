// Display helpers (time, delay status). Texts come from lib/i18n.js via t().

import { LOCALES } from "./i18n";

export const TZ = "Europe/Paris";

export const TRAIN_FIELDS = "id,number,type,origin,destination,dep,arr,delay_min,cancelled,stops,rt_updated_at,service_date,country";

// Shuttles such as Avignon Centre ↔ Avignon TGV have 6-digit numbers; they are not real TGVs
export const isShuttle = (tr) => /^\d{6,}$/.test(tr.number || "");

export function parisDate(offsetDays = 0) {
  const d = new Date(Date.now() + offsetDays * 86400000);
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}

// Minutes since midnight in Paris, with seconds as a fraction (for smooth train movement)
export function parisNowMin() {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" })
      .formatToParts(new Date()).map((x) => [x.type, x.value]),
  );
  return +p.hour * 60 + +p.minute + +p.second / 60;
}

export const parisTime = () => fromMin(Math.floor(parisNowMin()));

export const toMin = (hhmm) => {
  if (!hhmm) return 0;
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};

export const fromMin = (m) => {
  m = ((Math.round(m) % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
};

// Portuguese timetables are in Lisbon time, one hour behind Paris (the site clock); same summer-time dates
export const TZ_SHIFT = { pt: 60 };
export const localNowMin = (country) => parisNowMin() - (TZ_SHIFT[country] || 0);

// Countries without live data yet (Luxembourg): their trains are shown from the timetable only
export const SCHEDULE_ONLY = new Set(["pt"]); // Luxembourg has live data since 7.10.2026 (mobiliteit.lu)
// Belgium: the SNCB feed lists only trains that deviate, and on some lines it sends nothing at all
// (rt_quiet_lines in the database). Austria: DB Timetables has no data for many ÖBB trains (IC Villach–Salzburg…).
// There a train that has left without any live data is not "on time": it is shown from the timetable.
// Since 13.12.2026 the same holds in every country: a train that left a while ago and still has no live data at all
// is grey ("timetable only") instead of looking punctual. The wait is longer where live data reaches a train later
// (Germany polls its stations in turn), so a train is not greyed out in its first minutes.
// Before departure it looks like any other train.
export const QUIET_FEED = new Set(["be", "at"]);
const DEP_GRACE = 6; // minutes after departure (the Belgian live data comes every 3 minutes)
const DEP_GRACE_OTHER = 20; // other countries: a feed that covers every train, so only a long silence counts
let clock = { at: 0, today: "", now: 0 };
const parisClock = () => {
  if (Date.now() - clock.at > 15000) clock = { at: Date.now(), today: parisDate(0), now: parisNowMin() };
  return clock;
};
export const isScheduleOnly = (tr) => {
  if (tr.rt_updated_at) return false;
  if (SCHEDULE_ONLY.has(tr.country)) return true;
  if (tr.cancelled) return false;
  const { today, now } = parisClock();
  if (!tr.service_date || tr.service_date > today) return false;
  const grace = QUIET_FEED.has(tr.country) ? DEP_GRACE : DEP_GRACE_OTHER;
  return tr.service_date < today || now - (TZ_SHIFT[tr.country] || 0) > toMin(tr.dep) + grace;
};

// Timetable minutes of each stop from the start of the train's service day: after midnight they go past 24:00
// (a night train's 03:33 after 22:54 is 27:33). Decided on the timetable, like geo.trainPos.
export const stopMins = (stops) => {
  let add = 0, prev = null;
  return (stops || []).map((s) => {
    let m = toMin(s.time);
    if (prev != null && m + add < prev - 120) add += 1440;
    m += add; prev = m;
    return m;
  });
};
// "now" (Paris minutes since midnight) counted from the start of this train's service day, in its own local time:
// +1440 for yesterday's train still running after midnight, negative for tomorrow's
export const serviceMin = (tr, now) => {
  const today = parisClock().today;
  const days = tr.service_date && today ? Math.round((Date.parse(today) - Date.parse(tr.service_date)) / 86400000) : 0;
  return now - (TZ_SHIFT[tr.country] || 0) + days * 1440;
};

// GoVolta (Amsterdam–Paris, Amsterdam–Berlin) is only in the Dutch feed, which mostly has no times for it abroad and
// says 0 there: 328 was "on time" all through Germany and 80–115 min late at Hengelo, the first Dutch stop
// (18–21.12.2026). A 0 at a stop outside the Netherlands is therefore "no live data", not "on time".
// The same rule is in the database for the statistics: public.gv_no_live (supabase/migrations/20261222_govolta_no_live.sql).
const inNL = (s) => s.lat >= 51.5 && s.lon >= 3.3 && s.lon <= 7;
export const noLiveStop = (tr, s) => tr?.type === "GoVolta" && !!s && s.lat != null && !inNL(s) && !s.delay && !s.skipped;
// Is the train's delay unknown right now: its next stop (or the last one, once it has arrived) is such a stop
export function noLiveNow(tr) {
  if (tr.type !== "GoVolta" || tr.cancelled || tr.delay_min) return false;
  const all = tr.stops || [], mins = stopMins(all), now = serviceMin(tr, parisNowMin());
  let next = null;
  for (let i = 0; i < all.length; i++) {
    if (all[i].skipped) continue;
    next = all[i];
    if (mins[i] + (all[i].delay || 0) >= now) break;
  }
  return noLiveStop(tr, next);
}

export function statusOf(tr, t) {
  if (tr.cancelled) return { cls: "s-gone", label: t("cancelled"), key: "late", dot: null };
  if (isScheduleOnly(tr)) return { cls: "s-sched", label: t("schedLbl"), key: "sched", dot: "s-sched" };
  if (noLiveNow(tr)) return { cls: "s-sched", label: t("noLiveLbl"), key: "sched", dot: "s-sched" };
  const d = tr.delay_min || 0;
  if (d < 5) return { cls: "s-ok", label: d > 0 ? `+${d} min` : t("onTimeLbl"), key: "ontime", dot: "s-ok" };
  if (d < 15) return { cls: "s-warn", label: `+${d} min`, key: "late", dot: "s-warn" };
  return { cls: "s-bad", label: `+${d} min`, key: "late", dot: "s-bad" };
}

export function ago(iso, t, lang) {
  if (!iso) return "";
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return t("justNow");
  if (s < 3600) return t("minAgo", Math.floor(s / 60));
  if (s < 86400) return t("hAgo", Math.floor(s / 3600));
  return new Date(iso).toLocaleDateString(LOCALES[lang] || "en-GB");
}

export const trainHref = (id) => `/voz/${encodeURIComponent(id)}`;

export function filterTrains(trains, { type, status, q }, t) {
  // "05113" (Renfe's and other sites' way of writing the number) finds train 5113 too (4.12.2026)
  const query = (q || "").trim().toLowerCase().replace(/^0+(?=\d)/, "");
  return trains
    .filter((x) => !isShuttle(x))
    .filter((x) => type === "all" || x.type === type)
    .filter((x) => status === "all" || statusOf(x, t).key === status)
    .filter((x) => !query || [x.number, x.origin, x.destination, ...(x.stops || []).map((s) => s.name)].join(" ").toLowerCase().includes(query));
}

// Planned platform of a stop: stored "pf", or read from a Belgian stop id ("gs:nmbssncb:8814001_14" -> "14")
export const plannedPf = (s) => s.pf || ((s.id || "").match(/^gs:nmbssncb:\d{7}_(\d{1,3}[A-Z]{0,2})$/) || [])[1] || null;
