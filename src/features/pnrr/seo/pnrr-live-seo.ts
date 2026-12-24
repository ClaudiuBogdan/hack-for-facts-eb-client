import { SHARE_IMAGE_VERSIONS } from '@/lib/share-image-version'
import type { I18n } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { getSiteUrl } from "@/config/env";
import type { SupportedLocale } from "@/lib/i18n";
import { serializeForInlineScript } from "@/lib/inline-script-json";
import type { PnrrLiveHeadFacts } from "../lib/pnrr-live-route-loader";
import type { PnrrSearchState } from "@/schemas/pnrr";
import { normalizePnrrSeoSnapshotSearch } from "./pnrr-seo";

const PNRR_ROUTE_PATH = "/pnrr";
const PNRR_SHARE_IMAGE_PATH = "/pnrr/share-image.png";
const PNRR_SOCIAL_IMAGE_WIDTH = "1200";
const PNRR_SOCIAL_IMAGE_HEIGHT = "630";
const PNRR_OG_LOCALE: Readonly<Record<SupportedLocale, string>> = {
  ro: "ro_RO",
  en: "en_US",
};

/**
 * The share card's address for a release. The versioned URL lets crawlers and
 * CDNs fetch a fresh image when the active release changes. Without one, the
 * card reads the active release when it is fetched.
 */
export function buildPnrrLiveShareImageUrl({
  siteUrl,
  releaseId,
  locale = "ro",
}: {
  readonly siteUrl: string;
  readonly releaseId?: string;
  readonly locale?: SupportedLocale;
}): string {
  return `${siteUrl}${PNRR_SHARE_IMAGE_PATH}?${new URLSearchParams({ ...(releaseId ? { release: releaseId } : {}), ...(locale === "en" ? { lang: locale } : {}), iv: String(SHARE_IMAGE_VERSIONS.pnrr) }).toString()}`;
}

/**
 * The `/pnrr` head, built only from the active release, in the request's own
 * language (`translatorFor`). It names the release, dates the dataset by the
 * MIPE project snapshot (never by the ORDS capture), and shows no share card
 * for an abstained release. A release not read in time leaves the card without
 * a release, never the general picture: a chat app keeps the one it saw.
 */
export function buildPnrrLiveRouteHead({
  facts,
  locale,
  translator,
  siteUrl = getSiteUrl(),
  imageLang,
  search = {},
}: {
  readonly facts: PnrrLiveHeadFacts | null;
  readonly locale: SupportedLocale;
  readonly translator: I18n;
  readonly siteUrl?: string;
  /** The share card's language: English only when the page's URL says so (`shareImageLang`). */
  readonly imageLang?: "en";
  /** The page's search: the card states the unfiltered overview, so only that page names it (final review, #2). */
  readonly search?: Partial<PnrrSearchState>;
}) {
  const canonical = `${siteUrl}${PNRR_ROUTE_PATH}`;
  const title = translator._(
    msg`PNRR - National Recovery and Resilience Plan | Transparenta.eu`,
  );
  const description = translator._(
    msg`Progress, national totals and county distribution for PNRR projects reported by MIPE. The MIPE snapshot and ORDS capture dates appear separately.`,
  );
  const imageAlt = translator._(
    msg`Transparenta.eu preview for Romania PNRR projects`,
  );
  const reportedProjectCount = facts?.reportedProjectCount ?? null;
  // The card's figures are the overview with no data filter (the same key the server caches it under), on its tab.
  const showsCard = Object.keys(normalizePnrrSeoSnapshotSearch(search)).length === 0 && (search.view === undefined || search.view === "overview");
  const image =
    showsCard && facts?.releaseState !== "abstained"
      ? buildPnrrLiveShareImageUrl({ siteUrl, releaseId: facts?.releaseId, locale: imageLang ?? "ro" })
      : null;

  const dataset = {
    "@context": "https://schema.org",
    "@type": "Dataset",
    name: translator._(msg`Romania PNRR projects reported by MIPE`),
    description,
    url: canonical,
    ...(facts ? { identifier: facts.releaseId } : {}),
    ...(facts?.mipeProjectsAsOf
      ? { dateModified: facts.mipeProjectsAsOf.slice(0, 10) }
      : {}),
    spatialCoverage: { "@type": "Place", name: "Romania" },
    publisher: {
      "@type": "Organization",
      "@id": `${siteUrl}#organization`,
      name: "Transparenta.eu",
      url: siteUrl,
    },
    isBasedOn: "https://mfe.gov.ro/pnrr-dashboard",
    ...(reportedProjectCount !== null
      ? {
          measurementTechnique: translator._(
            msg`${reportedProjectCount} projects as reported by MIPE in the active release.`,
          ),
        }
      : {}),
  };

  const webPage = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    name: title,
    description,
    url: canonical,
    ...(image ? { image } : {}),
    isPartOf: { "@type": "WebSite", name: "Transparenta.eu", url: siteUrl },
    about: dataset,
  };

  const imageMeta = image
    ? [
        { property: "og:image", content: image },
        { property: "og:image:width", content: PNRR_SOCIAL_IMAGE_WIDTH },
        { property: "og:image:height", content: PNRR_SOCIAL_IMAGE_HEIGHT },
        { property: "og:image:alt", content: imageAlt },
        { name: "twitter:image", content: image },
        { name: "twitter:image:alt", content: imageAlt },
      ]
    : [];

  return {
    meta: [
      { title },
      { name: "description", content: description },
      { name: "robots", content: "index,follow" },
      { property: "og:type", content: "website" },
      { property: "og:site_name", content: "Transparenta.eu" },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:url", content: canonical },
      { property: "og:locale", content: PNRR_OG_LOCALE[locale] },
      ...imageMeta,
      // Without a card of its own the page shows the site's (`__root.tsx`), as large.
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: title },
      { name: "twitter:description", content: description },
    ],
    links: [{ rel: "canonical", href: canonical }],
    scripts: [
      {
        type: "application/ld+json",
        children: serializeForInlineScript(dataset),
      },
      {
        type: "application/ld+json",
        children: serializeForInlineScript(webPage),
      },
    ],
  };
}
