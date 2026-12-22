import { SITE_URL } from "@/lib/site";

// Rules for search engines: /robots.txt
// Train pages (/voz/…) exist only for one travel day and are not indexed: bots need not load them.
// SEO-tool crawlers bring no visitors but load thousands of pages, each one a server render (Vercel Active CPU):
// they are asked to stay away (24.11.2026). Google, Bing and the others keep full access.
const NO_CRAWL = ["AhrefsBot", "SemrushBot", "MJ12bot", "DotBot", "PetalBot", "Bytespider", "DataForSeoBot", "BLEXBot", "barkrowler", "SeekportBot", "serpstatbot",
  // AI crawlers that loaded thousands of train pages and their share pictures a day without sending visitors
  // (3.12.2026, Vercel observability: Amazonbot ~3,000 pages + ~3,000 pictures a day, about 2/3 of the Active CPU)
  "Amazonbot", "meta-externalagent",
  // 21.12.2026, Vercel observability 8–20.12: Meta's AI search indexer (~2,200 pages a day), Exa (~2,000 a day and
  // rising) and OpenAI's training crawler GPTBot together made ~23% of all requests and sent no visitors.
  // OpenAI's search crawler (OAI-SearchBot, ChatGPT search) stays allowed: it does send visitors.
  "meta-webindexer", "ExaBot", "ExaSearchBot", "GPTBot",
  // 22.12.2026: SE Ranking's backlink crawler (an SEO tool) sent ~3,300 requests in under two days
  "SERankingBacklinksBot"];
// The share picture of a train page (/train/…/opengraph-image) is drawn on the server, the most expensive thing
// the site renders. It is for LinkedIn, WhatsApp, X… when someone shares a train, not for search results, but Google
// and Bing fetched thousands of them (28.11.2026: 3 h 17 min of the free plan's 4 h of Vercel Active CPU used).
// Search engines are asked to skip it; share previews still get it. A crawler follows only its own group of rules,
// so the search engines' group repeats the general ones.
const SEARCH = ["Googlebot", "Googlebot-Image", "bingbot"];
// Crawl-delay (3.12.2026): Bing waits 10 s between pages (at most ~8,600 a day); Google ignores it and paces itself.
const PRIVATE = ["/prijava", "/voz/", "/certificate/"];
const OG = "/train/*/*/opengraph-image";
// Since 6.12.2026 every other crawler skips the share pictures too: after Amazonbot was asked to stay away, Amazon's
// search crawler (Amzn-SearchBot) loaded ~2,900 train pages and ~2,800 share pictures a day. The pictures only matter
// for link previews, so the preview bots of LinkedIn, Facebook/WhatsApp, X, Slack, Telegram, Discord… get their own
// group and still load them; the train pages themselves stay open to every search and AI crawler.
const PREVIEW = ["LinkedInBot", "facebookexternalhit", "Facebot", "Twitterbot", "WhatsApp", "Slackbot", "Slackbot-LinkExpanding", "TelegramBot", "Discordbot", "Pinterestbot", "redditbot", "SkypeUriPreview", "Mastodon", "Bluesky"];
export default function robots() {
  return {
    rules: [
      { userAgent: "*", allow: "/", disallow: [...PRIVATE, OG] },
      { userAgent: PREVIEW, allow: "/", disallow: PRIVATE },
      { userAgent: SEARCH, allow: "/", disallow: [...PRIVATE, OG], crawlDelay: 10 },
      { userAgent: NO_CRAWL, disallow: "/" },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
