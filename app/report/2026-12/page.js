import Link from "next/link";
import { trainPageHref } from "@/lib/trainpage";

// Monthly report: punctuality of long-distance and high-speed trains in Europe, December 2026.
// The figures are written into the page (from train_daily, 1.1.2027), so the page is built once and served as a
// static file: no database call and no server work per visit (Vercel Active CPU).
export const dynamic = "force-static";

const TITLE = "Train punctuality in Europe – December 2026";
const DESC = "How punctual were ICE, TGV, AVE, Eurostar, Railjet and Intercity trains in December 2026? 211,188 trains in 10 countries, measured at their last stop: Switzerland 97%, Netherlands 91%, Germany 52%. Monthly ranking, change since November, best and worst trains.";
export const metadata = {
  title: TITLE,
  description: DESC,
  alternates: { canonical: "/report/2026-12" },
  openGraph: { title: TITLE, description: DESC, url: "/report/2026-12", type: "article" },
};

// country, trains measured, % on time (≤ 5 min), % 15+ min late, average delay (min), % cancelled, % on time in November, note
const COUNTRIES = [
  ["ch", "Switzerland", 45409, 97.1, 1.1, 1.1, 0.4, 96.1],
  ["lu", "Luxembourg", 10778, 93.9, 1.8, 1.5, 0.6, 93.7],
  ["be", "Belgium", 38199, 92.9, 2.0, 1.6, 0.4, 95.5, "*"],
  ["nl", "Netherlands", 46412, 91.1, 3.0, 2.1, 1.0, 86.7],
  ["dk", "Denmark", 2070, 85.2, 4.4, 2.8, 0.2, null, "‡"],
  ["es", "Spain", 9550, 83.6, 8.0, 3.8, 0.6, 83.0, "‡"],
  ["fr", "France", 19713, 77.7, 16.1, 8.3, 0.4, 75.2],
  ["pl", "Poland", 9442, 68.5, 18.8, 10.3, 0.1, null, "‡"],
  ["at", "Austria", 3295, 62.8, 19.8, 10.6, 0.1, 59.1, "*"],
  ["de", "Germany", 26320, 52.2, 29.8, 14.5, 1.7, 41.5],
];
// % on time per week (Monday–Sunday; the first and last one are shorter)
const WEEKS = ["1–6 Dec", "7–13 Dec", "14–20 Dec", "21–27 Dec", "28–31 Dec"];
const WEEKLY = {
  ch: [97.5, 96.9, 96.8, 97.5, 97.0], lu: [93.6, 89.7, 95.2, 95.2, 97.0], be: [94.5, 90.8, 92.0, 94.7, 93.0], nl: [91.3, 86.9, 91.0, 94.2, 92.7],
  dk: [null, null, null, 85.5, 84.8], es: [84.0, 84.5, 79.1, 85.3, 86.2], fr: [74.7, 77.6, 78.8, 81.4, 73.9], pl: [null, null, 57.5, 74.8, 73.7],
  at: [51.9, 47.5, 65.9, 76.3, 73.1], de: [48.4, 41.1, 45.0, 63.9, 67.5],
};
// long-distance brands: trains measured, % on time, average delay
const BRANDS = [
  ["AVE / Avlo (Spain)", 5111, 84.7, 3.4, "‡"],
  ["TGV Lyria (France – Switzerland)", 2001, 82.5, 6.4],
  ["TGV INOUI / OUIGO (France)", 17508, 77.9, 8.0],
  ["Eurostar (Amsterdam – Brussels – Paris/London)", 977, 77.6, 6.5, "†"],
  ["Pendolino EIP (Poland)", 690, 70.7, 8.6, "‡"],
  ["Railjet (Austria)", 1313, 51.9, 11.4, "*"],
  ["ICE (Germany)", 18199, 50.7, 14.8],
  ["FlixTrain (Germany)", 616, 32.8, 34.3],
];
// [country, type, number, from, to, runs measured, runs on time, average delay]
const WORST = [
  ["de", "FLX", "1328", "Berlin Hbf", "Köln Hbf", 24, 1, 89.5],
  ["de", "ICE", "1541", "Köln Hbf", "Berlin Ostbahnhof", 26, 5, 64.0],
  ["de", "FLX", "1325", "Köln Hbf", "Dresden Hbf", 24, 1, 54.9],
  ["nl", "Night train", "420", "Nürnberg Hbf", "Amsterdam Centraal", 30, 6, 53.4],
  ["de", "ICE", "856", "Berlin Ostbahnhof", "Köln Hbf", 29, 3, 47.3],
];
const BEST = [
  ["ch", "Panorama", "951", "Chur", "Tirano (Bernina Express)", 31, 31, 0.4],
  ["es", "AVE", "3152", "Barcelona-Sants", "Madrid-Puerta de Atocha", 28, 28, 0.1],
  ["nl", "Eurostar", "9316", "Amsterdam Centraal", "Paris-Nord", 27, 27, 0.1],
  ["fr", "TGV INOUI", "7053", "Paris Gare du Nord", "Lille Flandres", 24, 24, 0.2],
];

// schema.org data for search engines and AI answers: a report (Article) about a dataset, with the publisher and the date
const LD = {
  "@context": "https://schema.org",
  "@graph": [
    { "@type": "Article", headline: TITLE, description: DESC, datePublished: "2027-01-01", inLanguage: "en",
      url: "https://www.trainpunctuality.com/report/2026-12", author: { "@type": "Organization", name: "Train Punctuality", url: "https://www.trainpunctuality.com" },
      publisher: { "@type": "Organization", name: "Train Punctuality", url: "https://www.trainpunctuality.com" } },
    { "@type": "Dataset", name: "Punctuality of long-distance and high-speed trains in Europe, December 2026",
      description: "Share of trains reaching their last stop at most 5 minutes late, per country and per high-speed brand, from the operators' open data (211,188 trains in 10 countries).",
      temporalCoverage: "2026-12-01/2026-12-31", spatialCoverage: "Switzerland, Luxembourg, Belgium, Netherlands, Denmark, Spain, France, Poland, Austria, Germany",
      creator: { "@type": "Organization", name: "Train Punctuality", url: "https://www.trainpunctuality.com" },
      url: "https://www.trainpunctuality.com/report/2026-12", isAccessibleForFree: true,
      license: "https://creativecommons.org/licenses/by/4.0/" },
  ],
};

const fmt = (n) => n.toLocaleString("en-GB");
const tone = (p) => (p >= 90 ? "s-ok" : p >= 75 ? "s-warn" : "s-bad");
const Pct = ({ p }) => p == null ? <span className="muted">–</span> : <span className={`pill ${tone(p)}`}>{p.toFixed(1)}%</span>;
const Change = ({ p, before }) => before == null ? <span className="muted">–</span> : <>{p - before >= 0.05 ? "+" : p - before <= -0.05 ? "−" : ""}{Math.abs(p - before).toFixed(1)}</>;
const total = COUNTRIES.reduce((a, c) => a + c[2], 0);

function Trains({ rows }) {
  return (
    <div className="ptable-wrap">
      <table className="tpstops">
        <thead><tr><th>Train</th><th>Route</th><th className="num">On time</th><th className="num">Avg. delay</th></tr></thead>
        <tbody>
          {rows.map(([c, type, num, from, to, runs, ok, avg]) => (
            <tr key={c + type + num}>
              <td style={{ whiteSpace: "nowrap" }}><Link href={trainPageHref(c, type, num)}>{type} {num}</Link></td>
              <td>{from} → {to}</td>
              <td className="num">{ok} / {runs}</td>
              <td className="num">{avg.toFixed(1)} min</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function DecemberReport() {
  return (
    <article>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(LD) }} />
      <Link href="/" className="back">← Train Punctuality</Link>
      <div className="thead">
        <h1>{TITLE}</h1>
        <p>Monthly report · {fmt(total)} long-distance and high-speed trains in 10 countries · published 1 January 2027</p>
      </div>

      <section className="card" style={{ marginTop: 16 }}>
        <h2 style={{ fontSize: "1.15em", marginTop: 0 }}>In short</h2>
        <p><b>Germany</b> made the biggest step: <b>52.2%</b> of its long-distance trains were on time, after 41.5% in November, and over the holidays (21–31 December) almost two in three. It still comes last: nearly half of the trains were more than 5 minutes late, and 3 in 10 arrived 15 minutes late or more.</p>
        <p><b>Switzerland</b> stayed the most punctual rail country for the second month in a row, with <b>97.1%</b> of its trains reaching their last stop at most 5 minutes late. Luxembourg (93.9%) passed Belgium (92.9%, down from 95.5%).</p>
        <p>The <b>Netherlands</b> went from 86.7% to <b>91.1%</b> and <b>France</b> from 75.2% to 77.7%, although France slipped back to 74% in the last days of the year. <b>Poland</b> and <b>Denmark</b> are in the report for the first time.</p>
      </section>

      <section className="card" style={{ marginTop: 16 }}>
        <h2 style={{ fontSize: "1.15em", marginTop: 0 }}>Ranking by country</h2>
        <div className="ptable-wrap">
          <table className="tpstops">
            <thead><tr><th>Country</th><th className="num">On time (≤ 5 min)</th><th className="num">vs. Nov</th><th className="num">15+ min late</th><th className="num">Avg. delay</th><th className="num">Cancelled</th><th className="num">Trains</th></tr></thead>
            <tbody>
              {COUNTRIES.map(([c, name, n, pct, l15, avg, canc, before, note]) => (
                <tr key={c}>
                  <td>{name}{note || ""}</td>
                  <td className="num"><Pct p={pct} /></td>
                  <td className="num"><Change p={pct} before={before} /></td>
                  <td className="num">{l15.toFixed(1)}%</td>
                  <td className="num">{avg.toFixed(1)} min</td>
                  <td className="num">{canc.toFixed(1)}%</td>
                  <td className="num">{fmt(n)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card" style={{ marginTop: 16 }}>
        <h2 style={{ fontSize: "1.15em", marginTop: 0 }}>Week by week</h2>
        <div className="ptable-wrap">
          <table className="tpstops">
            <thead><tr><th>Country</th>{WEEKS.map((w) => <th key={w} className="num">{w}</th>)}</tr></thead>
            <tbody>
              {COUNTRIES.map(([c, name]) => (
                <tr key={c}><td>{name}</td>{WEEKLY[c].map((p, i) => <td key={i} className="num"><Pct p={p} /></td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="muted small">Share of trains on time (at most 5 minutes late at their last stop), Monday to Sunday.</p>
      </section>

      <section className="card" style={{ marginTop: 16 }}>
        <h2 style={{ fontSize: "1.15em", marginTop: 0 }}>Trains by brand</h2>
        <div className="ptable-wrap">
          <table className="tpstops">
            <thead><tr><th>Train</th><th className="num">On time</th><th className="num">Avg. delay</th><th className="num">Trains</th></tr></thead>
            <tbody>
              {BRANDS.map(([name, n, pct, avg, note]) => (
                <tr key={name}><td>{name}{note || ""}</td><td className="num"><Pct p={pct} /></td><td className="num">{avg.toFixed(1)} min</td><td className="num">{fmt(n)}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div className="cols">
        <section className="card">
          <h2 style={{ fontSize: "1.15em", marginTop: 0 }}>Most delayed trains</h2>
          <Trains rows={WORST} />
          <p className="muted small">Highest average delay at the last stop, trains with at least 20 runs in December.</p>
        </section>
        <section className="card">
          <h2 style={{ fontSize: "1.15em", marginTop: 0 }}>Always on time</h2>
          <Trains rows={BEST} />
          <p className="muted small">On time on every day we measured them in December – four examples.</p>
        </section>
      </div>

      <section className="card" style={{ marginTop: 16 }}>
        <h2 style={{ fontSize: "1.15em", marginTop: 0 }}>How we measure</h2>
        <p>Every long-distance and high-speed train in our data is followed live, all day, from the operators&apos; open data (SNCF, SBB/opentransportdata.swiss, SNCB, NS, CFL, Deutsche Bahn, ÖBB, Renfe, PKP PLK, Rejseplanen). A train is <b>on time</b> when it reaches its <b>last stop at most 5 minutes late</b> – the same rule in every country, so the figures can be compared (the operators&apos; own statistics use 3, 5 or 6 minutes and count different trains). Cancelled trains are counted separately and not in the share on time.</p>
        <p className="small">* Belgium: SNCB publishes only the trains that deviate from the timetable, so trains without a message count as on time. Austria: live data for about a third of the trains only. † Eurostar: Amsterdam – Brussels – Paris/London trains as published in the Dutch data. ‡ Shorter period: Poland from 14 December, Denmark from 22 December, Spain until 29 December (since then Renfe&apos;s open data no longer contain delays). France: no live data on 14 December. Portugal is not in the ranking: we have its timetable but no live data yet.</p>
        <p className="small">Live delays of every train, station and route: <Link href="/">trainpunctuality.com</Link> · Records of the last 7 days: <Link href="/rekordi">records</Link> · <Link href="/report/2026-11">November 2026 report</Link> · <Link href="/train-punctuality-europe">Questions and answers</Link>. Journalists are welcome to use these figures, citing Train Punctuality.</p>
      </section>
    </article>
  );
}
