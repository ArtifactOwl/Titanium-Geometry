/**
 * Generates public/sitemap.xml — the list of pages for Google and other search
 * engines, built from the pages below plus every product in data/products.json.
 *
 * Runs automatically as part of `npm run build`, so new pieces are listed on
 * the next Vercel deploy. public/robots.txt points search engines at it:
 *     https://titaniumgeometry.com/sitemap.xml
 *
 * Sold pieces stay in: their pages are still up and link to commissions.
 */
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const DATA_FILE = path.join(ROOT, "data", "products.json");
const OUT_FILE = path.join(ROOT, "public", "sitemap.xml");

const SITE_URL = (process.env.SITE_URL || "https://titaniumgeometry.com").replace(/\/$/, "");

// Add new public pages here. Pages marked noindex (cart, success, receipt and
// the /fb ad pages) are left out, since a sitemap asks for the opposite.
const PAGES = [
  "/",
  "/shop",
  "/wearables",
  "/knives",
  "/why-titanium",
  "/previous-work",
  "/commission",
  "/contact",
  "/returns",
];

const xmlEscape = (s) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function main() {
  const data = JSON.parse(fs.readFileSync(DATA_FILE, "utf8"));
  const products = (data.products || []).map((p) => `/products/${encodeURIComponent(p.id)}`);
  const urls = [...PAGES, ...products].map((p) => `  <url><loc>${xmlEscape(SITE_URL + p)}</loc></url>`);

  fs.writeFileSync(
    OUT_FILE,
    '<?xml version="1.0" encoding="UTF-8"?>\n' +
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
      urls.join("\n") +
      "\n</urlset>\n",
    "utf8"
  );
  console.log(`sitemap.xml: ${PAGES.length} pages, ${products.length} products`);
}

main();
