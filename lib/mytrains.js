// "My trains" without an account (24.12.2026): the list is kept in the visitor's own browser. Before, saving needed a
// sign-in, and in two weeks only 9 of ~750 visitors of train pages went on to it. With an account the list is in the
// database (saved_trains) and sends email alerts; trains saved before signing in move there at sign-in.
import { parisDate, parisNowMin, serviceMin, stopMins } from "@/lib/format";

const KEY = "tp-my-trains";
export const MAX_TRAINS = 20; // the same limit as in the database (policy saved_trains_insert)
export const sameTrain = (a, b) => a.country === b.country && a.type === b.type && String(a.number) === String(b.number);
const pick = ({ country, type, number, origin, destination, dep }) => ({ country, type, number: String(number), origin: origin || null, destination: destination || null, dep: dep || null });

export function readLocal() {
  try {
    const l = JSON.parse(localStorage.getItem(KEY) || "[]");
    return Array.isArray(l) ? l.filter((x) => x && x.country && x.type && x.number) : [];
  } catch { return []; }
}
function writeLocal(list) {
  try { if (list.length) localStorage.setItem(KEY, JSON.stringify(list)); else localStorage.removeItem(KEY); return true; } catch { return false; }
}
export const isLocal = (tr) => readLocal().some((x) => sameTrain(x, tr));
export const removeLocal = (tr) => writeLocal(readLocal().filter((x) => !sameTrain(x, tr)));
// "ok", "full" or "blocked" (the browser does not let the site store anything)
export function addLocal(tr) {
  const l = readLocal();
  if (l.some((x) => sameTrain(x, tr))) return "ok";
  if (l.length >= MAX_TRAINS) return "full";
  return writeLocal([...l, pick(tr)]) ? "ok" : "blocked";
}

// After sign-in: trains saved in this browser go to the account. One that the database refuses (list full) stays here.
let moving = null;
export function moveToAccount(sb) {
  if (!readLocal().length) return Promise.resolve();
  moving ||= (async () => {
    for (const tr of readLocal()) {
      const { error } = await sb.from("saved_trains").upsert(pick(tr), { onConflict: "user_id,country,type,number", ignoreDuplicates: true });
      if (!error) removeLocal(tr);
    }
  })().catch(() => {}).finally(() => { moving = null; });
  return moving;
}

export const runDays = () => [parisDate(-1), parisDate(0)];
// Which run of a train to show now: today's, or yesterday's while it is still on its way after midnight (night trains)
export function currentRun(rows, days = runDays()) {
  const now = parisNowMin();
  const running = rows.find((r) => {
    if (r.service_date !== days[0]) return false;
    const m = stopMins(r.stops);
    return m.length && serviceMin(r, now) <= m[m.length - 1] + (r.delay_min || 0) + 30;
  });
  return running || rows.find((r) => r.service_date === days[1]) || null;
}
