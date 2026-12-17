import Link from "next/link";
import { trainPageHref } from "@/lib/trainpage";

// Monthly report: punctuality of long-distance and high-speed trains in Europe, November 2026.
// The figures are written into the page (from train_daily, 1.12.2026), so the page is built once and served as a
// static file: no database call and no server work per visit (Vercel Active CPU).
export const dynamic = "force-static";

const TITLE = "Train punctuality in Europe – November 2026";
const DESC = "How punctual were TGV, ICE, AVE, Eurostar, Railjet and Intercity trains in November 2026? 178,466 trains in 8 countries, measured at their last stop: Switzerland 96%, Belgium 96%, Germany 42%. Monthly ranking, weekly trend, best and worst trains.";
export const metadata = {
  title: TITLE,
  description: DESC,
  alternates: { canonical: "/report/2026-11" },
  openGraph: { title: TITLE, description: DESC, url: "/report/2026-11", type: "article" },
};

// country, trains measured, % on time (≤ 5 min), % 15+ min late, average delay (min), % cancelled, note
const COUNTRIES = [
  ["ch", "Switzerland", 41963, 96.1, 1.4, 1.3, 0.4],
  ["be", "Belgium", 34174, 95.5, 1.6, 1.0, 0.3, "*"],
  ["lu", "Luxembourg", 10284, 93.7, 2.2, 1.4, 0.9],
  ["nl", "Netherlands", 37289, 86.7, 4.7, 2.9, 1.7],
  ["es", "Spain", 8629, 83.0, 10.2, 4.7, 6.3],
  ["fr", "France", 18949, 75.2, 17.4, 8.2, 0.6],
  ["at", "Austria", 3725, 59.1, 24.6, 14.1, 0.1, "*"],
  ["de", "Germany", 23453, 41.5, 37.6, 18.5, 1.8],
];
// % on time per week (Monday–Sunday)
const WEEKS = ["2–8 Nov", "9–15 Nov", "16–22 Nov", "23–29 Nov"];
const WEEKLY = {
  ch: [96.4, 95.4, 96.0, 96.1], be: [95.2, 96.7, 95.0, 95.2], lu: [95.6, 96.9, 92.8, 88.9], nl: [91.7, 85.8, 85.3, 83.5],
  es: [84.8, 82.7, 82.4, 82.7], fr: [77.5, 82.0, 68.4, 73.0], at: [66.1, 54.2, 62.4, 53.3], de: [41.2, 43.4, 39.6, 40.1],
};
// high-speed brands: trains measured, % on time, average delay
const BRANDS = [
  ["AVE / Avlo (Spain)", 5578, 85.0, 4.3],
  ["TGV INOUI / OUIGO (France)", 18178, 75.7, 8.0],
  ["TGV Lyria (France – Switzerland)", 1932, 74.9, 8.5],
  ["Eurostar (Amsterdam – Brussels – Paris/London)", 766, 67.1, 10.8, "†"],
  ["Railjet (Austria)", 1523, 51.6, 15.8, "*"],
  ["ICE (Germany)", 16994, 40.3, 19.2],
];
// [country, type, number, from, to, runs measured, % on time, average delay]
const WORST = [
  ["de", "ICE", "854", "Berlin Hbf", "Köln Hbf", 29, 0, 72.0],
  ["de", "ICE", "856", "Berlin Hbf", "Köln Hbf", 30, 0, 64.5],
  ["de", "ICE", "844", "Berlin Hbf", "Köln Hbf", 30, 3, 63.9],
  ["de", "ICE", "556", "Berlin Hbf", "Köln Hbf", 29, 10, 57.7],
  ["de", "ICE", "106", "Basel SBB", "Hamburg-Altona", 30, 7, 55.8],
];
const BEST = [
  ["es", "AVE", "3982", "València", "Sevilla-Santa Justa", 30, 100, 0.0],
  ["nl", "Eurostar", "9382", "Amsterdam Centraal", "Paris-Nord", 23, 100, 0.1],
  ["fr", "TGV INOUI", "2751", "Paris Est", "Sedan", 30, 100, 0.3],
  ["de", "ICE", "312", "Köln Hbf", "Antwerpen Centraal", 29, 100, 0.7],
];

// schema.org data for search engines and AI answers: a report (Article) about a dataset, with the publisher and the date
const LD = {
  "@context": "https://schema.org",
  "@graph": [
    { "@type": "Article", headline: TITLE, description: DESC, datePublished: "2026-12-01", inLanguage: "en",
      url: "https://www.trainpunctuality.com/report/2026-11", author: { "@type": "Organization", name: "Train Punctuality", url: "https://www.trainpunctuality.com" },
      publisher: { "@type": "Organization", name: "Train Punctuality", url: "https://www.trainpunctuality.com" } },
    { "@type": "Dataset", name: "Punctuality of long-distance and high-speed trains in Europe, November 2026",
      description: "Share of trains reaching their last stop at most 5 minutes late, per country and per high-speed brand, from the operators' open data (178,466 trains in 8 countries).",
      temporalCoverage: "2026-11-01/2026-11-30", spatialCoverage: "Switzerland, Belgium, Luxembourg, Netherlands, Spain, France, Austria, Germany",
      creator: { "@type": "Organization", name: "Train Punctuality", url: "https://www.trainpunctuality.com" },
      url: "https://www.trainpunctuality.com/report/2026-11", isAccessibleForFree: true,
      license: "https://creativecommons.org/licenses/by/4.0/" },
  ],
};

const fmt = (n) => n.toLocaleString("en-GB");
const tone = (p) => (p >= 90 ? "s-ok" : p >= 75 ? "s-warn" : "s-bad");
const Pct = ({ p }) => <span className={`pill ${tone(p)}`}>{p.toFixed(1)}%</span>;
const total = COUNTRIES.reduce((a, c) => a + c[2], 0);

function Trains({ rows }) {
  return (
    <div className="ptable-wrap">
      <table className="tpstops">
        <thead><tr><th>Train</th><th>Route</th><th className="num">On time</th><th className="num">Avg. delay</th></tr></thead>
        <tbody>
          {rows.map(([c, type, num, from, to, runs, pct, avg]) => (
            <tr key={c + type + num}>
              <td style={{ whiteSpace: "nowrap" }}><Link href={trainPageHref(c, type, num)}>{type} {num}</Link></td>
              <td>{from} → {to}</td>
              <td className="num">{Math.round(pct * runs / 100)} / {runs}</td>
              <td className="num">{avg.toFixed(1)} min</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function NovemberReport() {
  return (
    <article>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(LD) }} />
      <Link href="/" className="back">← Train Punctuality</Link>
      <div className="thead">
        <h1>{TITLE}</h1>
        <p>Monthly report · {fmt(total)} long-distance and high-speed trains in 8 countries · published 1 December 2026</p>
      </div>

      <section className="card" style={{ marginTop: 16 }}>
        <h2 style={{ fontSize: "1.15em", marginTop: 0 }}>In short</h2>
        <p><b>Switzerland</b> was Europe&apos;s most punctual rail country in November: <b>96.1%</b> of its trains reached their last stop at most 5 minutes late, and it stayed above 95% every week. Belgium (95.5%) and Luxembourg (93.7%) follow.</p>
        <p><b>Germany</b> came last: only <b>41.5%</b> of its long-distance trains were on time, and <b>more than 1 in 3</b> (37.6%) arrived 15 minutes late or more. Five of the six most delayed trains of the month were ICE trains between Berlin and Köln.</p>
        <p><b>France</b> had a difficult second half of the month: from 82% on time in the week of 9 November to 68% a week later. Spain&apos;s AVE trains were the most punctual high-speed brand (85%), despite a rail strike on 10–12 November.</p>
      </section>

      <section className="card" style={{ marginTop: 16 }}>
        <h2 style={{ fontSize: "1.15em", marginTop: 0 }}>Ranking by country</h2>
        <div className="ptable-wrap">
          <table className="tpstops">
            <thead><tr><th>Country</th><th className="num">On time (≤ 5 min)</th><th className="num">15+ min late</th><th className="num">Avg. delay</th><th className="num">Cancelled</th><th className="num">Trains</th></tr></thead>
            <tbody>
              {COUNTRIES.map(([c, name, n, pct, l15, avg, canc, note]) => (
                <tr key={c}>
                  <td>{name}{note || ""}</td>
                  <td className="num"><Pct p={pct} /></td>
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
        <h2 style={{ fontSize: "1.15em", marginTop: 0 }}>High-speed trains</h2>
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
          <p className="muted small">Highest average delay at the last stop, trains with at least 15 runs in November.</p>
        </section>
        <section className="card">
          <h2 style={{ fontSize: "1.15em", marginTop: 0 }}>Always on time</h2>
          <Trains rows={BEST} />
          <p className="muted small">On time every day of the month – one example per high-speed brand.</p>
        </section>
      </div>

      <section className="card" style={{ marginTop: 16 }}>
        <h2 style={{ fontSize: "1.15em", marginTop: 0 }}>How we measure</h2>
        <p>Every long-distance and high-speed train in our data is followed live, all day, from the operators&apos; open data (SNCF, SBB/opentransportdata.swiss, SNCB, NS, CFL, Deutsche Bahn, ÖBB, Renfe). A train is <b>on time</b> when it reaches its <b>last stop at most 5 minutes late</b> – the same rule in every country, so the figures can be compared (the operators&apos; own statistics use 3, 5 or 6 minutes and count different trains). Cancelled trains are counted separately and not in the share on time.</p>
        <p className="small">* Belgium: SNCB publishes only the trains that deviate from the timetable, so trains without a message count as on time. Austria: live data for about a third of the trains only. † Eurostar: Amsterdam – Brussels – Paris/London trains as published in the Dutch data. Netherlands: no live data on 11–13 November. Spain: rail strike on 10–12 November (cancelled trains not in the share on time). Portugal is not in the ranking: we have its timetable but no live data yet.</p>
        <p className="small">Live delays of every train, station and route: <Link href="/">trainpunctuality.com</Link> · Records of the last 7 days: <Link href="/rekordi">records</Link> · <Link href="/train-punctuality-europe">Questions and answers</Link>. Journalists are welcome to use these figures, citing Train Punctuality.</p>
      </section>
    </article>
  );
}
