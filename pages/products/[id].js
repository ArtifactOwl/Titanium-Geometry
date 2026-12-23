import React, { useState, useEffect } from "react";
import { useRouter } from "next/router";
import Link from "next/link";
import Head from "next/head";
import products from "../../data/products.json";
import Header from "../../components/Header";
import { useCart } from "../../lib/cart";
import { COUNTRIES, PAYPAL_EMAIL, priceInfo, round2, shippingFor } from "../../lib/pricing";
import { trackAddToCart, trackViewContent } from "../../lib/fbpixel";
import Footer from "../../components/Footer";
import YouTubeEmbed from "../../components/YouTubeEmbed";
import Testimonials from "../../components/Testimonials";
import RelatedProducts from "../../components/RelatedProducts";
import { displaySrc, fallbackToFull, fullSrc, thumbSrc } from "../../lib/images";
import {
  DEFAULT_WEAR,
  PAYPAL_OPTION_NAME,
  WEAR_OPTIONS,
  canChooseWear,
  fittingsLabel,
  normaliseFittings,
  wearLabel,
  wearablePieces,
} from "../../lib/wear";
import {
  availableBundlesWith,
  bundleMembers,
  bundlesOverlap,
  isBundle,
  liveStatus,
  separatePrice,
} from "../../lib/bundles";
import { productDescription, productTitle } from "../../lib/seo";

// The bullet list under Details, used unless a product overrides it. Knives and
// tools need their own — the weight and the "never crack or peel" line are
// written for pendants and aren't true of everything.
export const DEFAULT_DETAILS = [
  "Individually laser engraved, colored, and cut",
  "Lightweight titanium (approximately 8 grams)",
  "Anodized color - will never crack or peel",
  "Extremely durable and scratch resistant",
  "Each piece is one of a kind",
];

// The standard list describes a pendant -- an 8 gram weight isn't true of a
// folding knife -- so knives and tools fall back to their own set. Mirrored as
// KNIFE_DETAILS in product_admin.py; keep the two identical.
export const KNIFE_DETAILS_GROUPS = ["Knives & Tools"];
export const KNIFE_DETAILS = [
  "Individually laser engraved and anodized",
  "Anodized color is grown from the titanium itself, so it won't crack or peel; high-wear edges can rub through over time with heavy use",
  "Each piece is one of a kind",
];

/** The bullets a product falls back to when it has none of its own. */
export function standardDetailsFor(product) {
  return product && KNIFE_DETAILS_GROUPS.includes(product.group) ? KNIFE_DETAILS : DEFAULT_DETAILS;
}

/** A product's own bullets when it has them, otherwise its category's standard. */
export function detailsFor(product) {
  const custom = product && product.details;
  if (Array.isArray(custom)) {
    const lines = custom.map((s) => String(s).trim()).filter(Boolean);
    if (lines.length) return lines;
  }
  return standardDetailsFor(product);
}

// Build one HTML file per product, so its title and description are in the page
// that search engines and link previews fetch rather than added by the browser.
export function getStaticPaths() {
  return {
    paths: products.products.map((p) => ({ params: { id: p.id } })),
    fallback: false,
  };
}

export function getStaticProps() {
  return { props: {} };
}

/** Title and description, looked up by id so they're there before the page loads. */
function ProductHead({ id }) {
  const product = products.products.find((p) => p.id === id);
  if (!product) return null;
  return (
    <Head>
      <title>{productTitle(product)}</title>
      <meta name="description" content={productDescription(product)} />
      <link rel="icon" href="/favicon.ico" />
    </Head>
  );
}

export default function ProductPage() {
  const router = useRouter();
  const { id } = router.query;
  
  const [product, setProduct] = useState(null);
  const [images, setImages] = useState([]);
  const [videos, setVideos] = useState([]);
  const [selectedCountry, setSelectedCountry] = useState("US");
  const [mainImage, setMainImage] = useState(0);
  // Which image number is open full size, or null. The full-resolution file is
  // only ever requested here — pages otherwise use the smaller derivatives.
  const [zoomed, setZoomed] = useState(null);
  // Cord or key ring. Same engraved piece either way, so it costs the same.
  const [wear, setWear] = useState(DEFAULT_WEAR);
  // A bundle's choices, one per wearable piece: { pieceId: "necklace" | … }.
  const [fittings, setFittings] = useState({});
  
  useEffect(() => {
    if (id) {
      const found = products.products.find(p => p.id === id);
      setProduct(found);
      
      // We'll detect images/videos from the folder
      // For now, assume images are numbered 1.jpg, 2.jpg, etc.
      // and videos are 1.mp4, 2.mp4, etc.
      if (found) {
        // Images are numbered 1.jpg, 2.jpg, ... — anything missing hides itself.
        // Keep MAX_IMAGES at least as high as the largest folder (see the
        // "Fix Image Names" button in product_admin.py).
        const MAX_IMAGES = 20;
        const possibleImages = [];
        for (let i = 1; i <= MAX_IMAGES; i++) {
          possibleImages.push({ folder: found.folder, n: i });
        }
        // A bundle shows its own group photos first, then the lead photo of
        // each piece in it, so nobody has to open every piece to see them.
        bundleMembers(found, products.products).forEach((m) => {
          possibleImages.push({ folder: m.folder, n: 1, label: m.name });
        });
        setMainImage(0);
        setImages(possibleImages);
        
        // Try video
        setVideos([`/pendants/${found.folder}/video.mp4`]);
      }
    }
  }, [id]);

  // Tell the pixel which piece is being viewed, so it can be retargeted later.
  useEffect(() => {
    if (product) trackViewContent(product, priceInfo(product).final);
  }, [product]);

  if (!product) {
    return <div style={pageStyle}><ProductHead id={id} /><p>Loading...</p></div>;
  }

  const pricing = priceInfo(product);
  const shippingRate = shippingFor(selectedCountry);
  const totalPrice = round2(pricing.final + shippingRate);
  const status = liveStatus(product, products.products);
  const bundle = isBundle(product);
  const members = bundleMembers(product, products.products);
  const partOf = availableBundlesWith(product, products.products);
  const main = images[mainImage] || { folder: product.folder, n: 1 };
  // A bundle offers a choice per wearable piece instead of one for the lot.
  const pieces = bundle ? wearablePieces(product, products.products) : [];
  const choices = normaliseFittings(fittings, pieces);
  const singleChoice = !bundle && canChooseWear(product);

  return (
    <div style={pageStyle}>
      <ProductHead id={id} />

      <Header />

      <main style={mainStyle}>
        {/* Breadcrumb */}
        <nav style={breadcrumbStyle}>
          <Link href="/shop" style={breadcrumbLinkStyle}>Shop</Link>
          <span style={{margin: "0 0.5rem"}}>/</span>
          <Link href={`/shop?group=${encodeURIComponent(product.group)}`} style={breadcrumbLinkStyle}>
            {product.group}
          </Link>
          <span style={{margin: "0 0.5rem"}}>/</span>
          <span>{product.name}</span>
        </nav>

        <div className="product-layout" style={productLayoutStyle}>
          {/* Image Gallery */}
          <div style={galleryStyle}>
            <div style={mainImageContainerStyle}>
              <ImageWithFallback
                src={displaySrc(main.folder, main.n)}
                fallback={fullSrc(main.folder, main.n)}
                alt={product.name}
                style={{ ...mainImageStyle, cursor: "zoom-in" }}
                onClick={() => setZoomed(main)}
                eager
              />
            </div>
            {/* Which piece the big photo shows, when it's one of a bundle's. */}
            {main.label && <p style={mainCaptionStyle}>{main.label}</p>}

            <button type="button" onClick={() => setZoomed(main)} style={zoomHintStyle}>
              🔍 Click the photo to see the engraving full size
            </button>

            {/* Thumbnails */}
            <div style={thumbnailsStyle}>
              {images.map(({ folder, n, label }, idx) => label ? null : (
                <ImageWithFallback
                  key={`${folder}/${n}`}
                  src={thumbSrc(folder, n)}
                  fallback={fullSrc(folder, n)}
                  alt={`${product.name} ${idx + 1}`}
                  style={{
                    ...thumbnailStyle,
                    border: mainImage === idx ? "2px solid #111827" : "2px solid transparent"
                  }}
                  onClick={() => setMainImage(idx)}
                />
              ))}
            </div>

            {/* A bundle's pieces get their own row, each photo named, so it's
                clear which is which when choosing pendant or keychain. */}
            {images.some((im) => im.label) && (
              <div style={pieceThumbsStyle}>
                {images.map(({ folder, n, label }, idx) => label && (
                  <button
                    key={`${folder}/${n}`}
                    type="button"
                    onClick={() => setMainImage(idx)}
                    style={pieceThumbButtonStyle}
                  >
                    <img
                      src={thumbSrc(folder, n)}
                      alt={label}
                      loading="lazy"
                      decoding="async"
                      onError={fallbackToFull(folder, n)}
                      style={{
                        ...pieceThumbStyle,
                        border: mainImage === idx ? "2px solid #111827" : "2px solid transparent",
                      }}
                    />
                    <span style={pieceThumbLabelStyle}>{label}</span>
                  </button>
                ))}
              </div>
            )}

            {/* Local video if exists */}
            <VideoWithFallback src={videos[0]} />
            
            {/* YouTube video if exists */}
            {product.youtubeId && (
              <div style={youtubeContainerStyle}>
                <YouTubeEmbed id={product.youtubeId} title={`${product.name} video`} />
              </div>
            )}
          </div>

          {/* Product Info */}
          <div style={infoStyle}>
            <h1 style={titleStyle}>{product.name}</h1>
            <p style={groupStyle}>{product.group}</p>
            
            {status === 'unavailable' ? (
              <div style={soldNoticeStyle}>
                <span style={soldBadgeStyle}>NO LONGER AVAILABLE</span>
                <p>
                  One of the pieces in this bundle has sold on its own, so the set can&apos;t be
                  bought together any more. Any pieces still available are listed below at
                  their own prices.
                </p>
              </div>
            ) : status === 'sold' ? (
              <div style={soldNoticeStyle}>
                <span style={soldBadgeStyle}>SOLD</span>
                <p>{bundle ? "This bundle has been sold." : "This piece has been sold."} <Link href="/commission" style={{color: "#2563eb"}}>Request a similar piece</Link></p>
              </div>
            ) : status === 'pending' ? (
              <div style={pendingNoticeStyle}>
                <span style={pendingBadgeStyle}>PENDING</span>
                <p style={{marginTop: "0.5rem"}}>This {bundle ? "bundle" : "piece"} is currently unavailable. Interested in a similar design?</p>
                <PendingContactForm productName={product.name} />
              </div>
            ) : (
              <>
                {pricing.onSale ? (
                  <div style={priceStyle}>
                    <span style={salePriceStyle}>${pricing.final}</span>
                    <span style={originalPriceStyle}>${pricing.list}</span>
                    <span style={saleBadgeStyle}>SALE</span>
                    <div style={savingsStyle}>
                      You save ${(pricing.list - pricing.final).toFixed(2)}
                    </div>
                  </div>
                ) : (
                  <p style={priceStyle}>${pricing.final}</p>
                )}
                
                {product.itemId && (
                  <p style={itemIdStyle}>Item #{product.itemId}</p>
                )}

                {bundle && <BundleSavings product={product} price={pricing.final} />}
                {!bundle && partOf.map((b) => (
                  <PartOfBundle key={b.id} bundle={b} />
                ))}

                {pieces.length > 0 && (
                  <div style={wearBoxStyle}>
                    <span style={labelStyle}>How would you like each piece?</span>
                    {pieces.map((piece) => (
                      <div key={piece.id} style={fittingRowStyle}>
                        <span style={fittingNameStyle}>
                          <img
                            src={thumbSrc(piece.folder)}
                            alt=""
                            loading="lazy"
                            decoding="async"
                            onError={fallbackToFull(piece.folder)}
                            style={fittingThumbStyle}
                          />
                          {piece.name}
                        </span>
                        {WEAR_OPTIONS.map((option) => (
                          <label key={option.value} style={fittingOptionStyle}>
                            <input
                              type="radio"
                              name={`wear-${piece.id}`}
                              value={option.value}
                              checked={choices[piece.id] === option.value}
                              onChange={() =>
                                setFittings((prev) => ({ ...prev, [piece.id]: option.value }))
                              }
                            />
                            <span>{option.label}</span>
                          </label>
                        ))}
                      </div>
                    ))}
                    <p style={wearNoteStyle}>Same pieces either way — only the fitting changes.</p>
                  </div>
                )}

                {singleChoice && (
                  <div style={wearBoxStyle}>
                    <span style={labelStyle}>Wear it as:</span>
                    {WEAR_OPTIONS.map((option) => (
                      <label key={option.value} style={wearOptionStyle}>
                        <input
                          type="radio"
                          name="wear"
                          value={option.value}
                          checked={wear === option.value}
                          onChange={() => setWear(option.value)}
                        />
                        <span>
                          <strong>{option.label}</strong>{" "}
                          <span style={{ color: "#6b7280" }}>({option.hint})</span>
                        </span>
                      </label>
                    ))}
                    <p style={wearNoteStyle}>
                      Same piece either way — only the fitting changes.
                    </p>
                  </div>
                )}

                {/* Shipping Selector */}
                <div style={shippingBoxStyle}>
                  <label style={labelStyle}>Ship to:</label>
                  <select 
                    value={selectedCountry}
                    onChange={(e) => setSelectedCountry(e.target.value)}
                    style={selectStyle}
                  >
                    {COUNTRIES.map(country => (
                      <option 
                        key={country.code} 
                        value={country.code}
                        disabled={country.disabled}
                      >
                        {country.name}
                        {country.rate !== null && country.rate > 0 ? ` (+$${country.rate})` : ''}
                        {country.rate === 0 ? ' (Free shipping)' : ''}
                      </option>
                    ))}
                  </select>
                  
                  {shippingRate > 0 && (
                    <p style={shippingNoteStyle}>
                      International shipping: +${shippingRate}
                    </p>
                  )}
                  
                  <p style={totalStyle}>
                    Total: <strong>${totalPrice}</strong>
                  </p>
                </div>

                {/* PayPal Button */}
                <form 
                  action="https://www.paypal.com/cgi-bin/webscr" 
                  method="post" 
                  target="_top"
                  style={paypalFormStyle}
                >
                  <input type="hidden" name="cmd" value="_xclick" />
                  <input type="hidden" name="business" value={PAYPAL_EMAIL} />
                  <input type="hidden" name="item_name" value={`${product.itemId ? product.itemId + ' - ' : ''}${product.name} - Titanium Geometry`} />
                  <input type="hidden" name="item_number" value={product.id} />
                  <input type="hidden" name="amount" value={totalPrice} />
                  <input type="hidden" name="currency_code" value="USD" />
                  <input type="hidden" name="no_shipping" value="2" />
                  <input type="hidden" name="return" value="https://titaniumgeometry.com/success" />
                  <input type="hidden" name="cancel_return" value="https://titaniumgeometry.com/shop" />
                  <input type="hidden" name="notify_url" value="https://titaniumgeometry.com/api/paypal-webhook" />
                  {singleChoice && (
                    <>
                      <input type="hidden" name="on0" value={PAYPAL_OPTION_NAME} />
                      <input type="hidden" name="os0" value={wearLabel(wear)} />
                    </>
                  )}
                  {pieces.length > 0 && (
                    <>
                      <input type="hidden" name="on0" value={PAYPAL_OPTION_NAME} />
                      <input type="hidden" name="os0" value={fittingsLabel(choices, pieces)} />
                    </>
                  )}
                  
                  <button type="submit" style={buyButtonStyle}>
                    Buy Now - ${totalPrice}
                  </button>
                </form>

                <AddToCartButton product={product} wear={wear} fittings={pieces.length ? choices : null} />

                <p style={secureNoteStyle}>
                  🔒 Secure checkout via PayPal. Pay with credit card or PayPal balance.
                </p>
              </>
            )}

            {/* Every piece in a bundle, each linking to its own page and price —
                shown even once the bundle is gone, as the way to the pieces
                that are left. */}
            {bundle && members.length > 0 && (
              <BundleContents members={members} />
            )}

            {/* Description */}
            <div style={descriptionStyle}>
              <h2 style={descTitleStyle}>Description</h2>
              <p>{product.description}</p>
              
              {/* A knife with no size and no bullets of its own yet would
                  otherwise show an empty Details heading. */}
              {/* A bundle's pieces carry their own details; the standard
                  pendant bullets (weight and so on) don't describe a set. */}
              {(!bundle || Array.isArray(product.details)) &&
                ((product.size && String(product.size).trim()) || detailsFor(product).length > 0) && (
                <>
                  <h3 style={detailsTitleStyle}>Details</h3>
                  <ul style={detailsListStyle}>
                    {/* Size leads the list, and is left out entirely when unset. */}
                    {product.size && String(product.size).trim() && (
                      <li>
                        <strong>Size:</strong> {String(product.size).trim()}
                      </li>
                    )}
                    {detailsFor(product).map((line, i) => (
                      <li key={i}>{line}</li>
                    ))}
                  </ul>
                </>
              )}

              <Testimonials title="What Buyers Say" limit={2} compact group={product.group} />
            </div>
          </div>
        </div>

        {!bundle && <RelatedProducts product={product} />}
      </main>

      {zoomed !== null && (
        <Lightbox
          folder={zoomed.folder}
          n={zoomed.n}
          name={product.name}
          onClose={() => setZoomed(null)}
        />
      )}

      <Footer />
    </div>
  );
}

/**
 * Full-resolution view. This is the only place the original file is fetched, so
 * a buyer who wants to inspect the engraving gets every pixel of it, while
 * ordinary browsing stays on the small derivatives.
 */
function Lightbox({ folder, n, name, onClose }) {
  const [loaded, setLoaded] = useState(false);

  // Escape closes it, and the page behind mustn't scroll while it's open.
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [onClose]);

  return (
    <div style={lightboxStyle} onClick={onClose} role="dialog" aria-modal="true" aria-label={`${name} full size`}>
      {!loaded && <div style={lightboxLoadingStyle}>Loading full resolution…</div>}
      <img
        src={fullSrc(folder, n)}
        alt={`${name} at full resolution`}
        onLoad={() => setLoaded(true)}
        onClick={(e) => e.stopPropagation()}
        style={{ ...lightboxImageStyle, opacity: loaded ? 1 : 0 }}
      />
      <button type="button" onClick={onClose} style={lightboxCloseStyle} aria-label="Close">
        ✕
      </button>
      <p style={lightboxHintStyle}>Pinch or scroll to zoom · tap outside to close</p>
    </div>
  );
}

// Add to cart, so several pieces can be bought together with one shipping charge
function AddToCartButton({ product, wear, fittings }) {
  const { add, remove, has, ids } = useCart();
  const inCart = has(product.id);
  // A piece already in the cart as part of a bundle mustn't be bought twice.
  const inCartBundle = products.products.find(
    (b) => isBundle(b) && b.bundle.includes(product.id) && ids.includes(b.id)
  );

  // Another bundle in the cart that shares a piece with this one: both can't
  // be bought, so adding this one swaps it out.
  const clashing = isBundle(product)
    ? products.products.filter(
        (b) => b.id !== product.id && ids.includes(b.id) && bundlesOverlap(product, b)
      )
    : [];

  if (!inCart && inCartBundle) {
    return (
      <div style={{ marginBottom: "1rem" }}>
        <Link href="/cart" style={{ ...addToCartStyle, background: "#047857", display: "block", textAlign: "center", textDecoration: "none" }}>
          ✓ In your cart as part of {inCartBundle.name}
        </Link>
      </div>
    );
  }

  return (
    <div style={{ marginBottom: "1rem" }}>
      {inCart ? (
        <Link href="/cart" style={{ ...addToCartStyle, background: "#047857", display: "block", textAlign: "center", textDecoration: "none" }}>
          ✓ In your cart — view cart
        </Link>
      ) : (
        <button
          style={addToCartStyle}
          onClick={() => {
            // The bundle replaces any of its pieces already in the cart, and
            // any other bundle sharing one of them.
            if (isBundle(product)) product.bundle.forEach((id) => remove(id));
            clashing.forEach((b) => remove(b.id));
            add(product.id, wear, fittings);
            trackAddToCart(product, priceInfo(product).final);
          }}
        >
          {clashing.length ? "Swap for This Bundle" : "Add to Cart"}
        </button>
      )}
      {!inCart && clashing.length > 0 && (
        <p style={{ fontSize: "0.8rem", color: "#b45309", textAlign: "center", margin: "0.4rem 0 0" }}>
          Your cart has {clashing.map((b) => b.name).join(" and ")}, which shares pieces with
          this one — this bundle will replace it.
        </p>
      )}
      <p style={{ fontSize: "0.8rem", color: "#6b7280", textAlign: "center", margin: "0.4rem 0 0" }}>
        Buying more than one? Add them to your cart — shipping is charged once.
      </p>
    </div>
  );
}

// On a bundle: what the pieces cost one at a time, and what the set saves.
function BundleSavings({ product, price }) {
  const separately = separatePrice(product, products.products);
  const saving = round2(separately - price);
  if (!(separately > 0)) return null;
  return (
    <p style={bundleSavingsStyle}>
      {product.bundle.length} pieces · ${separately.toFixed(2)} bought separately
      {saving > 0 && (
        <>
          {" "}
          — <strong>you save ${saving.toFixed(2)}</strong>
        </>
      )}
    </p>
  );
}

// On a piece: the bundle(s) it is also sold in.
function PartOfBundle({ bundle }) {
  const price = priceInfo(bundle).final;
  const saving = round2(separatePrice(bundle, products.products) - price);
  return (
    <Link href={`/products/${bundle.id}`} style={partOfStyle}>
      <span style={partOfLabelStyle}>Part of a bundle</span>
      <span>
        <strong>{bundle.name}</strong> — all {bundle.bundle.length} pieces for ${price}
        {saving > 0 ? ` (save $${saving.toFixed(2)})` : ""} →
      </span>
    </Link>
  );
}

// On a bundle: each piece, linking to its own listing at its own price.
function BundleContents({ members }) {
  return (
    <section style={bundleContentsStyle}>
      <h2 style={bundleContentsTitleStyle}>In this bundle</h2>
      <p style={bundleContentsNoteStyle}>
        Each piece is also listed on its own — tap one to see it up close.
      </p>
      {members.map((m) => {
        const memberStatus = liveStatus(m, products.products);
        const p = priceInfo(m);
        return (
          <Link key={m.id} href={`/products/${m.id}`} style={bundleRowStyle}>
            <img
              src={thumbSrc(m.folder)}
              alt={m.name}
              loading="lazy"
              decoding="async"
              style={bundleThumbStyle}
            />
            <span style={{ flex: 1, minWidth: 0 }}>
              <span style={bundleRowNameStyle}>{m.name}</span>
              <span style={bundleRowMetaStyle}>
                {m.group}
                {m.itemId ? ` · Item #${m.itemId}` : ""}
              </span>
            </span>
            <span style={bundleRowPriceStyle}>
              {memberStatus === "available" ? `$${p.final}` : memberStatus.toUpperCase()}
            </span>
          </Link>
        );
      })}
    </section>
  );
}

const fittingRowStyle = {
  display: "flex",
  flexWrap: "wrap",
  alignItems: "center",
  gap: "0.35rem 1rem",
  padding: "0.45rem 0",
  borderTop: "1px solid #e5e7eb",
};
const fittingNameStyle = {
  flex: "1 1 100%",
  display: "flex",
  alignItems: "center",
  gap: "0.5rem",
  fontWeight: 600,
  fontSize: "0.9rem",
};
const fittingThumbStyle = {
  width: "36px",
  height: "36px",
  objectFit: "cover",
  borderRadius: "4px",
  flexShrink: 0,
  background: "#f3f4f6",
};
const fittingOptionStyle = {
  display: "flex",
  alignItems: "center",
  gap: "0.35rem",
  fontSize: "0.9rem",
  cursor: "pointer",
};

const bundleSavingsStyle = {
  margin: "-0.25rem 0 1rem",
  color: "#047857",
  fontSize: "0.95rem",
};
const partOfStyle = {
  display: "flex",
  flexDirection: "column",
  gap: "0.15rem",
  margin: "0 0 1rem",
  padding: "0.7rem 0.9rem",
  border: "2px solid #111827",
  borderRadius: "8px",
  background: "#f9fafb",
  color: "#111827",
  textDecoration: "none",
  fontSize: "0.95rem",
};
const partOfLabelStyle = {
  fontSize: "0.75rem",
  fontWeight: 700,
  letterSpacing: "0.05em",
  textTransform: "uppercase",
  color: "#6b7280",
};
const bundleContentsStyle = {
  margin: "0 0 1.5rem",
  padding: "1rem",
  border: "1px solid #e5e7eb",
  borderRadius: "8px",
};
const bundleContentsTitleStyle = { fontSize: "1.1rem", margin: "0 0 0.25rem" };
const bundleContentsNoteStyle = { color: "#6b7280", fontSize: "0.85rem", margin: "0 0 0.75rem" };
const bundleRowStyle = {
  display: "flex",
  alignItems: "center",
  gap: "0.75rem",
  padding: "0.5rem 0",
  borderTop: "1px solid #f3f4f6",
  color: "inherit",
  textDecoration: "none",
};
const bundleThumbStyle = {
  width: "56px",
  height: "56px",
  objectFit: "cover",
  borderRadius: "6px",
  flexShrink: 0,
  background: "#f3f4f6",
};
const bundleRowNameStyle = {
  display: "block",
  fontWeight: 600,
  color: "#2563eb",
  textDecoration: "underline",
  textUnderlineOffset: "2px",
};
const bundleRowMetaStyle = { display: "block", color: "#6b7280", fontSize: "0.8rem" };
const bundleRowPriceStyle = { fontWeight: 600, whiteSpace: "nowrap" };

const addToCartStyle = {
  width: "100%",
  padding: "0.875rem",
  fontSize: "1rem",
  fontWeight: 600,
  background: "#111827",
  color: "white",
  border: "none",
  borderRadius: "6px",
  cursor: "pointer",
};

// Helper component for images with fallback.
// Lazy by default — the gallery probes up to 20 files per folder, and there is
// no reason to pull them all before the buyer clicks a thumbnail. The main
// image passes eager, since it's the thing they came to see.
function ImageWithFallback({ src, alt, style, onClick, eager = false, fallback }) {
  const [current, setCurrent] = useState(src);
  const [failed, setFailed] = useState(false);

  // The gallery walks through image numbers, so the source changes in place.
  useEffect(() => {
    setCurrent(src);
    setFailed(false);
  }, [src]);

  if (failed) return null;

  return (
    <img
      src={current}
      alt={alt}
      loading={eager ? "eager" : "lazy"}
      decoding="async"
      fetchpriority={eager ? "high" : undefined}
      style={style}
      onClick={onClick}
      onError={() => {
        // A piece photographed since the last `python make_images.py` has no
        // resized copy yet. Show the full-size original rather than nothing —
        // heavier, but a missing photo costs a sale.
        if (fallback && current !== fallback) setCurrent(fallback);
        else setFailed(true);
      }}
    />
  );
}

// Helper component for video with fallback
function VideoWithFallback({ src }) {
  const [error, setError] = useState(false);
  
  if (error) return null;
  
  return (
    <video 
      controls 
      style={videoStyle}
      onError={() => setError(true)}
    >
      <source src={src} type="video/mp4" />
    </video>
  );
}

// Contact form for pending items
function PendingContactForm({ productName }) {
  const [formData, setFormData] = useState({ email: '', colors: '', size: '', notes: '' });
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const emailSubject = `Interest in: ${productName}`;
  const mailtoLink = `mailto:titaniumgeometry@gmail.com?subject=${encodeURIComponent(emailSubject)}`;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      const response = await fetch('https://formspree.io/f/mjgnrkoe', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        },
        body: JSON.stringify({
          _subject: `Interest in: ${productName}`,
          productName: productName,
          type: 'pending-interest',
          email: formData.email,
          colors: formData.colors,
          size: formData.size
        })
      });
      // Formspree can return HTTP 200 with an error body, so check the body too.
      const data = await response.json().catch(() => ({}));
      if (response.ok && !data.errors) {
        setSubmitted(true);
      } else {
        throw new Error('Form failed');
      }
    } catch (err) {
      setError("Couldn't send automatically — please use \"Email Instead\" below.");
    }
    setSubmitting(false);
  };

  if (submitted) {
    return <p style={{color: "#059669", fontWeight: 500}}>✓ Request sent! I'll be in touch soon.</p>;
  }

  return (
    <form onSubmit={handleSubmit} style={pendingFormStyle}>
      <input
        type="email"
        placeholder="Your email *"
        required
        value={formData.email}
        onChange={(e) => setFormData({...formData, email: e.target.value})}
        style={pendingInputStyle}
      />
      <input
        type="text"
        placeholder="Color preferences"
        value={formData.colors}
        onChange={(e) => setFormData({...formData, colors: e.target.value})}
        style={pendingInputStyle}
      />
      <input
        type="text"
        placeholder="Size preferences"
        value={formData.size}
        onChange={(e) => setFormData({...formData, size: e.target.value})}
        style={pendingInputStyle}
      />
      <div style={{display: "flex", gap: "0.5rem"}}>
        <button type="submit" style={pendingButtonStyle} disabled={submitting}>
          {submitting ? "Sending…" : "Send Interest"}
        </button>
        <a href={mailtoLink} style={{...pendingButtonStyle, background: "#6b7280", textDecoration: "none", textAlign: "center"}}>
          Email Instead
        </a>
      </div>
      {error && <p style={{color: "#b91c1c", fontSize: "0.85rem", margin: 0}}>{error}</p>}
    </form>
  );
}

// Styles
const pageStyle = {
  fontFamily: "'Segoe UI', system-ui, sans-serif",
  minHeight: "100vh",
  display: "flex",
  flexDirection: "column",
};




const mainStyle = {
  flex: 1,
  padding: "2rem",
  maxWidth: "1200px",
  margin: "0 auto",
  width: "100%",
};

const breadcrumbStyle = {
  marginBottom: "1.5rem",
  fontSize: "0.9rem",
  color: "#6b7280",
};

const breadcrumbLinkStyle = {
  color: "#2563eb",
  textDecoration: "none",
};

// Two columns on a desktop. The className matters: inline styles can't carry a
// media query, so the collapse to a single column below 768px lives with the
// global styles in _app.js and overrides the value below.
const productLayoutStyle = {
  display: "grid",
  gridTemplateColumns: "1fr 1fr",
  gap: "3rem",
};

const galleryStyle = {
  display: "flex",
  flexDirection: "column",
  gap: "1rem",
};

const mainImageContainerStyle = {
  width: "100%",
  aspectRatio: "1",
  background: "#f3f4f6",
  borderRadius: "8px",
  overflow: "hidden",
};

const mainImageStyle = {
  width: "100%",
  height: "100%",
  objectFit: "contain",
};

const zoomHintStyle = {
  display: "block",
  width: "100%",
  margin: "0.5rem 0 0.75rem",
  padding: "0.4rem",
  background: "none",
  border: "none",
  color: "#2563eb",
  fontSize: "0.85rem",
  cursor: "zoom-in",
  textAlign: "center",
};

const lightboxStyle = {
  position: "fixed",
  inset: 0,
  zIndex: 1000,
  background: "rgba(17,24,39,0.94)",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  padding: "1rem",
  // Let a phone pan around the full-size image rather than trapping it.
  overflow: "auto",
  cursor: "zoom-out",
};

const lightboxImageStyle = {
  maxWidth: "100%",
  maxHeight: "100%",
  objectFit: "contain",
  transition: "opacity 0.2s",
  cursor: "default",
};

const lightboxLoadingStyle = {
  position: "absolute",
  color: "#e5e7eb",
  fontSize: "0.95rem",
};

const lightboxCloseStyle = {
  position: "fixed",
  top: "1rem",
  right: "1rem",
  width: 44,
  height: 44,
  borderRadius: "999px",
  border: "none",
  background: "rgba(255,255,255,0.15)",
  color: "#fff",
  fontSize: "1.2rem",
  cursor: "pointer",
};

const lightboxHintStyle = {
  position: "fixed",
  bottom: "0.75rem",
  left: 0,
  right: 0,
  textAlign: "center",
  color: "#9ca3af",
  fontSize: "0.8rem",
  margin: 0,
  pointerEvents: "none",
};

const wearBoxStyle = {
  border: "1px solid #e5e7eb",
  borderRadius: "8px",
  padding: "0.9rem 1rem",
  margin: "0 0 1rem",
};

const wearOptionStyle = {
  display: "flex",
  gap: "0.55rem",
  alignItems: "baseline",
  padding: "0.3rem 0",
  cursor: "pointer",
  fontSize: "0.95rem",
};

const wearNoteStyle = {
  margin: "0.4rem 0 0",
  fontSize: "0.8rem",
  color: "#6b7280",
};

const thumbnailsStyle = {
  display: "flex",
  gap: "0.5rem",
  flexWrap: "wrap",
};

const mainCaptionStyle = {
  margin: "0.4rem 0 0",
  textAlign: "center",
  fontWeight: 600,
  fontSize: "0.95rem",
};

const pieceThumbsStyle = {
  display: "flex",
  gap: "0.75rem",
  flexWrap: "wrap",
  marginTop: "0.75rem",
};

const pieceThumbButtonStyle = {
  width: "100px",
  padding: 0,
  border: "none",
  background: "none",
  cursor: "pointer",
  textAlign: "center",
  font: "inherit",
};

const pieceThumbStyle = {
  width: "100px",
  height: "100px",
  objectFit: "cover",
  borderRadius: "6px",
  display: "block",
};

const pieceThumbLabelStyle = {
  display: "block",
  marginTop: "0.3rem",
  fontSize: "0.78rem",
  lineHeight: 1.25,
  color: "#374151",
};

const thumbnailStyle = {
  width: "60px",
  height: "60px",
  objectFit: "cover",
  borderRadius: "4px",
  cursor: "pointer",
};

const videoStyle = {
  width: "100%",
  borderRadius: "8px",
  marginTop: "1rem",
};

const youtubeContainerStyle = {
  width: "100%",
  marginTop: "1rem",
};


const infoStyle = {
  display: "flex",
  flexDirection: "column",
};

const titleStyle = {
  fontSize: "1.75rem",
  marginBottom: "0.25rem",
};

const groupStyle = {
  color: "#6b7280",
  marginBottom: "1rem",
};

const priceStyle = {
  fontSize: "1.5rem",
  fontWeight: "bold",
  marginBottom: "1.5rem",
};

const salePriceStyle = {
  color: "#dc2626",
  marginRight: "0.75rem",
};

const originalPriceStyle = {
  textDecoration: "line-through",
  color: "#9ca3af",
  fontSize: "1.1rem",
  marginRight: "0.75rem",
};

const saleBadgeStyle = {
  background: "#dc2626",
  color: "white",
  padding: "0.3rem 0.7rem",
  borderRadius: "4px",
  fontSize: "0.95rem",
  fontWeight: "bold",
  letterSpacing: "0.06em",
  verticalAlign: "middle",
};

const savingsStyle = {
  color: "#dc2626",
  fontSize: "0.95rem",
  fontWeight: 600,
  marginTop: "0.35rem",
};

const itemIdStyle = {
  fontSize: "0.9rem",
  color: "#6b7280",
  marginBottom: "1rem",
  fontFamily: "monospace",
};

const soldNoticeStyle = {
  background: "#fef2f2",
  border: "1px solid #fecaca",
  borderRadius: "8px",
  padding: "1rem",
  marginBottom: "1.5rem",
};

const soldBadgeStyle = {
  background: "#ef4444",
  color: "white",
  padding: "0.25rem 0.75rem",
  borderRadius: "4px",
  fontSize: "0.85rem",
  fontWeight: "bold",
};

const pendingNoticeStyle = {
  background: "#fffbeb",
  border: "1px solid #fcd34d",
  borderRadius: "8px",
  padding: "1rem",
  marginBottom: "1.5rem",
};

const pendingBadgeStyle = {
  background: "#f59e0b",
  color: "white",
  padding: "0.25rem 0.75rem",
  borderRadius: "4px",
  fontSize: "0.85rem",
  fontWeight: "bold",
};

const pendingFormStyle = {
  marginTop: "1rem",
  display: "flex",
  flexDirection: "column",
  gap: "0.5rem",
};

const pendingInputStyle = {
  padding: "0.5rem",
  border: "1px solid #d1d5db",
  borderRadius: "4px",
  fontSize: "0.9rem",
};

const pendingButtonStyle = {
  padding: "0.5rem 1rem",
  background: "#f59e0b",
  color: "white",
  border: "none",
  borderRadius: "4px",
  cursor: "pointer",
  fontWeight: 500,
};

const shippingBoxStyle = {
  background: "#f9fafb",
  border: "1px solid #e5e7eb",
  borderRadius: "8px",
  padding: "1rem",
  marginBottom: "1rem",
};

const labelStyle = {
  display: "block",
  marginBottom: "0.5rem",
  fontWeight: 500,
};

const selectStyle = {
  width: "100%",
  padding: "0.75rem",
  borderRadius: "6px",
  border: "1px solid #d1d5db",
  fontSize: "1rem",
  marginBottom: "0.5rem",
};

const shippingNoteStyle = {
  fontSize: "0.9rem",
  color: "#6b7280",
  margin: "0.5rem 0",
};

const totalStyle = {
  fontSize: "1.1rem",
  marginTop: "0.75rem",
  paddingTop: "0.75rem",
  borderTop: "1px solid #e5e7eb",
};

const paypalFormStyle = {
  marginBottom: "1rem",
};

const buyButtonStyle = {
  width: "100%",
  padding: "1rem",
  fontSize: "1.1rem",
  fontWeight: "bold",
  background: "#0070ba",
  color: "white",
  border: "none",
  borderRadius: "6px",
  cursor: "pointer",
};

const secureNoteStyle = {
  fontSize: "0.85rem",
  color: "#6b7280",
  textAlign: "center",
};

const descriptionStyle = {
  marginTop: "2rem",
  paddingTop: "2rem",
  borderTop: "1px solid #e5e7eb",
};

const descTitleStyle = {
  fontSize: "1.25rem",
  marginBottom: "0.75rem",
};

const detailsTitleStyle = {
  fontSize: "1rem",
  marginTop: "1.5rem",
  marginBottom: "0.5rem",
};

const detailsListStyle = {
  paddingLeft: "1.25rem",
  color: "#4b5563",
};

