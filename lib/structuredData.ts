import { isoToChicago } from './chicagoTime';
import { parseBuildPrices } from './buildPrices';
import { BRAND, PRODUCTS, SELLER_COMPANY_NUMBER, SELLER_NAME, SITE_URL, YOUTUBE_CHANNEL_URL, type ProductId } from './site';
import { isoDuration, youtubeWatchUrl, type SiteVideo } from './video';

// schema.org data shared by the page templates. Everything here has to match what the page shows.

type Node = Record<string, unknown>;

const SHARE_IMAGE = {
  url: '/opengraph-image.png',
  width: 1200,
  height: 630,
  alt: `${BRAND}: check Illinois rental fees against the 2027 fee law, 765 ILCS 705/35.`,
};

/** Search results cut titles at about 60 characters. */
export const TITLE_MAX = 60;

/**
 * The <title> for a page: "Title · FeeState" (the root layout's template) when that fits in
 * TITLE_MAX characters and the title does not already name the brand; otherwise the title alone.
 */
export function pageTitle(title: string): string | { absolute: string } {
  const suffix = ` · ${BRAND}`;
  return title.includes(BRAND) || title.length + suffix.length > TITLE_MAX ? { absolute: title } : title;
}

/** Open Graph and Twitter tags for a page. A page's openGraph replaces its parent's, so each page sets all of it. */
export function shareMetadata(page: { title: string; description: string; url: string; type?: 'website' | 'article' }) {
  const { title, description, url, type = 'website' } = page;
  return {
    openGraph: { siteName: BRAND, locale: 'en_US', title, description, url, type, images: [SHARE_IMAGE] },
    twitter: { card: 'summary_large_image' as const, title, description, images: [SHARE_IMAGE.url] },
  };
}

const ORG_ID = `${SITE_URL}/#organization`;

/** Points at the one publisher described on the home page. */
export const organizationRef: Node = { '@type': 'Organization', '@id': ORG_ID, name: BRAND, url: `${SITE_URL}/` };

export function siteGraph(): Node[] {
  return [
    {
      ...organizationRef,
      legalName: SELLER_NAME,
      logo: `${SITE_URL}/icon.png`,
      sameAs: [YOUTUBE_CHANNEL_URL],
      identifier: { '@type': 'PropertyValue', propertyID: 'UK Companies House number', value: SELLER_COMPANY_NUMBER },
      address: {
        '@type': 'PostalAddress',
        streetAddress: '71-75 Shelton Street, Covent Garden',
        addressLocality: 'London',
        postalCode: 'WC2H 9JQ',
        addressCountry: 'GB',
      },
    },
    { '@type': 'WebSite', '@id': `${SITE_URL}/#website`, name: BRAND, url: `${SITE_URL}/`, publisher: { '@id': ORG_ID } },
  ];
}

export function breadcrumbs(crumbs: { name: string; url: string }[]): Node {
  return {
    '@type': 'BreadcrumbList',
    itemListElement: crumbs.map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c.name, item: c.url })),
  };
}

/** A paid product with its current offer, or null if the build did not see it on sale. */
export function productNode(id: ProductId, description: string, url: string): Node | null {
  const price = parseBuildPrices(process.env.NEXT_PUBLIC_BUILD_PRICES)[id];
  if (!price || !PRODUCTS[id].live) return null;
  // The promotion ends at this instant, so its last valid day is the Chicago date just before it.
  const lastDay = price.promo ? isoToChicago(new Date(Date.parse(price.promo.endsAt) - 1000).toISOString())[0] : null;
  return {
    '@type': 'Product',
    name: PRODUCTS[id].name,
    description,
    url,
    image: `${SITE_URL}/opengraph-image.png`,
    brand: { '@type': 'Brand', name: BRAND },
    offers: {
      '@type': 'Offer',
      url,
      price: (price.cents / 100).toFixed(2),
      priceCurrency: 'USD',
      availability: 'https://schema.org/InStock',
      seller: { '@id': ORG_ID },
      ...(lastDay ? { priceValidUntil: lastDay } : {}),
    },
  };
}

/** The share image, as a full URL, for Article and Product nodes. */
export const SHARE_IMAGE_URL = `${SITE_URL}${SHARE_IMAGE.url}`;

/** A law the page is about, as schema.org Legislation. Only laws the page names in its header or body. */
export function legislationNode(name: string, identifier: string, url: string | null, jurisdiction: string): Node {
  return {
    '@type': 'Legislation',
    name,
    legislationIdentifier: identifier,
    legislationJurisdiction: jurisdiction,
    ...(url ? { url } : {}),
  };
}

/** JSON for a <script type="application/ld+json">, safe to place in HTML. */
export function jsonLd(graph: Node[]): string {
  return JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replace(/</g, '\\u003c');
}

/** schema.org VideoObject for a page that shows the video, with one Clip per chapter. */
export function videoNode(video: SiteVideo, pageUrl: string): Node {
  return {
    '@type': 'VideoObject',
    '@id': `${pageUrl}#video`,
    name: video.title,
    description: video.description,
    thumbnailUrl: [`${SITE_URL}${video.poster.src}`, `https://i.ytimg.com/vi/${video.id}/maxresdefault.jpg`],
    uploadDate: video.uploadDate,
    duration: isoDuration(video.seconds),
    embedUrl: `https://www.youtube.com/embed/${video.id}`,
    url: youtubeWatchUrl(video.id),
    inLanguage: 'en-US',
    publisher: organizationRef,
    creator: { '@type': 'Organization', name: BRAND, url: `${SITE_URL}/` },
    hasPart: video.chapters.map((c, i) => ({
      '@type': 'Clip',
      name: c.label,
      startOffset: c.start,
      endOffset: video.chapters[i + 1]?.start ?? video.seconds,
      url: youtubeWatchUrl(video.id, c.start),
    })),
  };
}
