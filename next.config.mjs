// Pages rendered on each request (train and route pages for seven days, station pages for 30 minutes) are kept by Vercel's CDN, so a search
// engine or bot that loads the same page again does not run the server function each time (24.11.2026: the free plan's
// 4 hours of Active CPU were 75% used). The CDN cache is not ISR: it costs no ISR writes. These pages read no cookies,
// and today's delays on a train page are loaded in the browser, so a copy that is a little older shows the same thing.
// Vercel-CDN-Cache-Control is read only by Vercel's CDN; browsers still get Next's own Cache-Control.
const cdn = (s, swr) => [{ key: "Vercel-CDN-Cache-Control", value: `max-age=${s}, stale-while-revalidate=${swr}` }];

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Title, description and canonical always in <head> (22.12.2026). By default Next streams them into <body> for
  // browsers, and the CDN then served that copy to bots too: 45 of 94 pages checked had them in the body.
  htmlLimitedBots: /.*/,
  // station pages whose station got a clean name (supabase/migrations/20261129_stop_names_all.sql)
  async redirects() {
    return [
      { source: "/station/de/augsburg-hauptbahnhof", destination: "/station/de/augsburg-hbf", permanent: true },
      { source: "/station/lu/hettange-grande-gare-sncf", destination: "/station/lu/hettange-grande", permanent: true },
      // Berlin Hbf had two names (upper and lower level), and FlixTrain doubles had English ones (until 23.12.2026)
      { source: "/station/de/berlin-hbf-tief", destination: "/station/de/berlin-hbf", permanent: true },
      { source: "/route/de/berlin-hbf-tief--:b", destination: "/route/de/berlin-hbf--:b", permanent: true },
      { source: "/route/de/:a--berlin-hbf-tief", destination: "/route/de/:a--berlin-hbf", permanent: true },
      { source: "/station/de/berlin-central-station-flixtrain", destination: "/station/de/berlin-hbf", permanent: true },
      { source: "/station/de/hamburg-central-station-flixtrain", destination: "/station/de/hamburg-hbf", permanent: true },
      { source: "/station/de/:s-flixtrain", destination: "/station/de/:s", permanent: true },
    ];
  },
  async headers() {
    return [
      { source: "/train/:country/:slug", headers: cdn(604800, 604800) }, // the 7-day numbers change slowly; 7 days (3.12: bots loaded ~9,000 train pages a day)
      { source: "/train/:country/:slug/:image", headers: cdn(604800, 604800) }, // the share picture (opengraph-image…), the only address below a train page
      { source: "/route/:country/:slug", headers: cdn(604800, 604800) },
      { source: "/station/:country/:slug", headers: cdn(1800, 3600) }, // today's departures are on the page; 30 min (1.12: Active CPU 3 h 34 min of 4 h)
    ];
  },
};
export default nextConfig;
