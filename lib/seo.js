// Meta title and description for product pages, built from products.json, and
// the canonical address for every page.
//
// Static pages write theirs directly in <Head>. Product pages share one file,
// so the wording comes from each piece's own name and description.

import { isBundle } from "./bundles";
import { canChooseWear } from "./wear";

const SITE_NAME = "Titanium Geometry";
const SITE_URL = "https://titaniumgeometry.com";

/**
 * The official address of a page, without any ?group= or #hash. The site also
 * answers at www, and Google had filed the homepage under that instead.
 */
export const canonicalUrl = (path) => SITE_URL + path.split(/[?#]/)[0];

// Where the reusable standard text starts. Everything from there on is the same
// for every piece (what's included, shipping, care), so it's no use as a summary.
const STANDARD_TEXT_LINE =
  /^\s*(Includes\s*:|Includes necklace and gift box|Shipping\s*:|Care\s*:|•\s*Gift box\s*$)/i;

/** Pendants, as opposed to knives, tools, pins and bundles. */
const isPendant = (product) => canChooseWear(product) && !isBundle(product);

/**
 * "Cyborg Being - Titanium Pendant | Titanium Geometry". A name that already
 * says "pendant" isn't told so twice: "Night City Pendant" becomes
 * "Night City Titanium Pendant".
 */
export function productTitle(product) {
  let name = product.name.trim();
  if (isPendant(product)) {
    const saysPendant = /\b(titanium\s+)?pendant\b/i;
    name = saysPendant.test(name)
      ? name.replace(saysPendant, "Titanium Pendant")
      : `${name} - Titanium Pendant`;
  }
  return `${name} | ${SITE_NAME}`;
}

/** The part of a description written for this piece, on one line. */
function ownDescription(product) {
  const lines = String(product.description || "").split("\n");
  const end = lines.findIndex((line) => STANDARD_TEXT_LINE.test(line));
  return (end === -1 ? lines : lines.slice(0, end)).join(" ").replace(/\s+/g, " ").trim();
}

/**
 * The item's own description. Pieces that only have the standard text get a
 * sentence with their name and size instead, so those pages don't all match.
 */
export function productDescription(product) {
  const own = ownDescription(product);
  if (own) return own;

  const name = product.name.replace(/[\s-]*titanium pendant\s*$/i, "").trim();
  const size = String(product.size || "").trim();
  const what = isPendant(product)
    ? "a one-of-a-kind titanium pendant, individually laser engraved, cut, and anodized."
    : "a one-of-a-kind titanium piece, individually laser engraved and anodized.";
  return `${name}: ${what}${size ? ` Size: ${size}.` : ""}`;
}
