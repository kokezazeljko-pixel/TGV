// Which train and route pages Google may show (31.12.2026).
// On 30.12.2026 at 8:00 the site all but vanished from Google Search: from ~3,000 impressions a day to 70, with no manual
// action, security issue or removal request. Of ~17,700 pages in the sitemap only ~650 ever had a click from Google. So
// Google now gets the pages people really look for: the trains and routes in google-pages.json (those in the
// Search Console export of the last three months, plus the numbers that replaced some of them on 13.12.), every station and the
// guides. A train that crosses a border keeps one page, in the country with most clicks or the longest part of its way.
// The other pages work as before and stay open to Bing, ChatGPT and the rest: only the "googlebot" tag says noindex.
// They must stay crawlable (not in robots.txt), or Google never sees the tag. To give pages back: add them to the list.
import LIST from "./google-pages.json";

const trains = Object.fromEntries(Object.entries(LIST.trains).map(([c, l]) => [c, new Set(l)]));
const routes = Object.fromEntries(Object.entries(LIST.routes).map(([c, l]) => [c, new Set(l)]));
// by number, not by type: a number that changes type (Alvia → Intercity) keeps its place
export const googleTrain = (country, number) => !!trains[country]?.has(String(number).toLowerCase());
export const googleRoute = (country, slug) => !!routes[country]?.has(slug);
// for generateMetadata: <meta name="googlebot" content="noindex, follow">, nothing for the other search engines
export const NOT_IN_GOOGLE = { googleBot: { index: false, follow: true } };
