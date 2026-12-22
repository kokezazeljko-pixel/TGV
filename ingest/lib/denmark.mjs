// Denmark (Rejseplan, Rejsekort & Rejseplan A/S): timetable for the whole country as GTFS, free download without an
// account since 12.2026, CC BY 4.0 (credit: Rejseplanen), new file about every 14 days, valid at least two months ahead.
// Live data comes as SIRI-ET through the Danish National Access Point (Vejdirektoratets Dataudveksleren, account needed).
export const DK_STATIC_URL = "https://www.rejseplanen.info/labs/GTFS.zip";

// Long-distance trains are named by category in routes.txt (route_short_name): DSB IC, ICL (IC Lyn), ECE (EuroCity
// Express Copenhagen – Hamburg), RJ (Railjet Copenhagen – Berlin – Prague), and Snälltåget's day and night trains
// (line "083", Malmö/Copenhagen – Hamburg – Berlin/Stockholm/Oslo/Austria). Kept out: RE and Vores Tog (regional), S-tog,
// Lokaltog and the Öresundståg.
const DK_CATS = { IC: "IC", ICL: "ICL", ECE: "EC", EC: "EC", RJ: "Railjet" };
export function detectDanishType(route = {}, agencyName = "") {
  if (String(route.route_type).trim() !== "2") return null;
  if (/snälltåget/i.test(agencyName)) return "Snälltåget";
  return DK_CATS[(route.route_short_name || "").trim().toUpperCase()] || null;
}

// Danish stations have stop ids 0000086xxxxx (UIC 86); a train is kept if it stops in Denmark
export const isDanishStop = (id = "") => /^0*86\d{5}$/.test(String(id).trim());

// "Odense St." -> "Odense", "Svenstrup St. (Jylland)" -> "Svenstrup (Jylland)", "Halmstad Centralstation" -> "Halmstad",
// "Hamburg-Eidelstedt Bf" -> "Hamburg-Eidelstedt"
export const dkStopName = (raw = "") => raw.trim().replace(/\s+St\.(?=\s*\(|$)/, "").replace(/\s+(station|Centralstation|Bf)$/, "");

// DSB train numbers come zero-padded in trip_short_name ("000306" -> "306")
export const dkNumber = (s = "") => String(s).trim().replace(/^0+(?=\d)/, "");
