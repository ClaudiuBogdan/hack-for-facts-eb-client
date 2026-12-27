import { FOREXEBUG_REPORTS_URL } from "../lib/execution-source";
import { canonicalEntityCui } from '../lib/entity-page-views';
import { isExecutionReport, pinnedCityHallScope, sharedBudgetPart, type BudgetPart } from './budget-part';
import { isCardName } from '@/lib/share-image-name'
import { SHARE_IMAGE_VERSIONS } from '@/lib/share-image-version'
import { msg } from "@lingui/core/macro";
import { getSiteUrl } from "@/config/env";
import type { Currency, Normalization } from "@/schemas/charts";
import {
  resolveEntityPageRoutePolicy,
  type EntityPageRouteHeadContract,
} from "@/features/entities/page-core/seo/entity-page-route-policy";
import type { EntityPageRouteId } from "@/features/entities/page-core/types";
import { formatEntityDisplayName } from "@/features/entities/lib/entity-display-name";
import { isPartialYear } from "@/components/entities/partial-year";
import { translatorFor } from "@/lib/i18n";
import { buildRouteHead, DESCRIPTION_MAX_LENGTH, formatCompactAmount, localizedPageUrl, type SeoLocale } from "@/lib/page-head";
import { siteOrganizationId } from "@/lib/site-organization";

export type ShareLocale = "ro" | "en";

export type EntityShareFilterContext = {
  readonly year: number;
  readonly period: "YEAR" | "MONTH" | "QUARTER";
  readonly month?: string;
  readonly quarter?: string;
  readonly reportType?: string;
  readonly mainCreditorCui?: string;
  readonly normalization: Normalization;
  readonly currency: Currency;
  readonly inflationAdjusted: boolean;
  readonly showPeriodGrowth: boolean;
  /** The page's address names no period: the picture may go back to the last year with figures when the default one has none. */
  readonly orLastYear?: boolean;
  readonly lang?: ShareLocale;
};

export type EntitySeoSnapshot = {
  readonly cui: string;
  readonly name?: string | null;
  readonly entityType?: string | null;
  /** A budget reporter that is not on the public institutions list (`EntityDetailsData.unlisted`): never indexed. */
  readonly unlisted?: true;
  /** No other institution stands above it (`EntityDetailsData.stands_alone`); absent when one does, or it is not known. */
  readonly standsAlone?: true;
  /** The report the view shows. */
  readonly defaultReportType?: string | null;
  /** The institution's own report, which the page opens with, where the view shows another. */
  readonly ownReportType?: string;
  readonly countyName?: string | null;
  readonly population?: number | null;
  readonly totalIncome?: number | null;
  readonly totalExpenses?: number | null;
  readonly budgetBalance?: number | null;
  /** The data's newest year with all twelve months loaded (`EntityDetailsData.latestCompleteYear`): a later year is partial. */
  readonly latestCompleteYear?: number | null;
  readonly filterContext: EntityShareFilterContext;
};

export type EntityRouteHeadContract = EntityPageRouteHeadContract<EntitySeoSnapshot>;

const SITE_NAME = "Transparenta.eu";
const SHARE_IMAGE_WIDTH = 1200;
const SHARE_IMAGE_HEIGHT = 630;

/** The share image keeps the page's view in its query, so the preview shows the figures the link shows. */
function buildEntityShareImageUrlFromPath(params: {
  readonly siteUrl: string;
  readonly shareImagePathname: string;
  readonly context: EntityShareFilterContext;
}): string {
  const query = new URLSearchParams();

  query.set("year", String(params.context.year));
  query.set("period", params.context.period);
  query.set("normalization", params.context.normalization);
  query.set("currency", params.context.currency);
  query.set("inflation_adjusted", String(params.context.inflationAdjusted));
  query.set("show_period_growth", String(params.context.showPeriodGrowth));

  if (params.context.month) query.set("month", params.context.month);
  if (params.context.quarter) query.set("quarter", params.context.quarter);
  if (params.context.reportType) query.set("report_type", params.context.reportType);
  if (params.context.mainCreditorCui) {
    query.set("main_creditor_cui", params.context.mainCreditorCui);
  }
  if (params.context.orLastYear) query.set("latest", "1");
  if (params.context.lang) query.set("lang", params.context.lang);

  query.set("iv", String(SHARE_IMAGE_VERSIONS.entity));
  return `${params.siteUrl}${params.shareImagePathname}?${query.toString()}`;
}

export function buildEntityShareImageUrl(params: {
  readonly siteUrl?: string;
  readonly cui: string;
  readonly context: EntityShareFilterContext;
  readonly routeId?: EntityPageRouteId;
}): string {
  const siteUrl = params.siteUrl ?? getSiteUrl();
  const routeId = params.routeId ?? "entities";
  const routePolicy = resolveEntityPageRoutePolicy({
    routeId,
    cui: params.cui,
  });

  return buildEntityShareImageUrlFromPath({
    siteUrl,
    shareImagePathname: routePolicy.shareImagePathname,
    context: params.context,
  });
}

/** Folded for comparison only: case and diacritics ignored ("BUCUREȘTI" = "Bucuresti"). */
function foldName(value: string): string {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("ro-RO");
}

/** "Comuna Ciugud (Alba)": the county, unless the name already carries it ("Municipiul Bucuresti"). */
function nameWithPlace(name: string, countyName: string | null | undefined, locale: SeoLocale): string {
  const county = countyName?.trim() ? formatEntityDisplayName(countyName, locale) : null;
  if (!county || foldName(name).includes(foldName(county))) return name;
  return `${name} (${county})`;
}


/**
 * The schema.org type the entity really is. Public authorities and the
 * institutions they run are `GovernmentOrganization`; schools, hospitals and
 * libraries have their own types; anything else (a utility company, an
 * association, an uncategorised entity) is a plain `Organization`.
 */
export function schemaOrgTypeForEntity(entityType: string | null | undefined): string {
  const type = entityType ?? "";
  // The API's own vocabulary (server REFERENCE_ENTITY_TYPES, 14 live values).
  const API_TYPES: Readonly<Record<string, string>> = {
    uat: "GovernmentOrganization",
    central_authority: "GovernmentOrganization",
    public_entity: "GovernmentOrganization",
    public_order: "GovernmentOrganization",
    justice: "GovernmentOrganization",
    penitentiary: "GovernmentOrganization",
    social: "GovernmentOrganization",
    education: "EducationalOrganization",
    research: "ResearchOrganization",
    health: "MedicalOrganization",
  };
  if (API_TYPES[type]) return API_TYPES[type];
  // The client's finer categories (entity-categories-*.json).
  if (type.startsWith("edu_")) return "EducationalOrganization";
  if (type === "health_general_hospital" || type === "health_special_hospital") return "Hospital";
  if (type.startsWith("health_")) return "MedicalOrganization";
  if (type === "culture_library") return "Library";
  if (type === "culture_museum") return "Museum";
  if (["admin_", "finance_", "public_order_", "justice_", "defence_", "social_", "environment_"].some((prefix) => type.startsWith(prefix))) {
    return "GovernmentOrganization";
  }
  // culture, sports, utilities, transport, uncategorised: an organisation, no more is claimed.
  return "Organization";
}

/**
 * The figures go into the description only when they mean what the sentence
 * says: a whole year, in amounts as reported. Per-capita, inflation-adjusted
 * or part-year figures would need their own wording, and those views are not
 * indexed anyway (`isStateVariant`).
 */
function isPlainYearView(snapshot: EntitySeoSnapshot): boolean {
  const { filterContext } = snapshot;
  return filterContext.period === "YEAR" && filterContext.normalization === "total" && !filterContext.inflationAdjusted;
}

function hasYearFigures(snapshot: EntitySeoSnapshot): boolean {
  return (
    typeof snapshot.totalIncome === "number" &&
    typeof snapshot.totalExpenses === "number" &&
    typeof snapshot.budgetBalance === "number"
  );
}

/** The budget was read and has nothing for the year (`null`), as opposed to not read at all (`undefined`, e.g. the INS view). */
function hasReadNoYearFigures(snapshot: EntitySeoSnapshot): boolean {
  return snapshot.totalIncome === null && snapshot.totalExpenses === null && snapshot.budgetBalance === null;
}

export type EntityRouteHeadInput = {
  readonly contract: EntityRouteHeadContract;
  /** The language this request renders in (`match.context.locale`). */
  readonly locale: string | undefined;
  /**
   * The URL carries view state beyond `lang` (`?year=2023`, `?view=…`): such a
   * page is a variant of the bare one and is not indexed (owner, D1, 2026-11-28).
   */
  readonly isStateVariant: boolean;
  /**
   * The view shows the budget (the default view). On contracts, commitments,
   * INS or profile the head quotes no budget figures and claims nothing about
   * a budget the view does not show. Defaults to true.
   */
  readonly showsBudget: boolean;
  /** The page's own search: whether it names a period decides what the picture shows when the default year is empty. */
  readonly search: Readonly<Record<string, unknown>> | undefined;
  readonly now?: Date;
};

/**
 * The entity page's head, in the request's language: "Name — Buget 2025 —
 * Transparenta.eu", a description with the year's income, expenses and balance
 * as the page's KPI cards show them, the bare page's canonical with its
 * `?lang=en` twin, and JSON-LD for the page and the entity.
 *
 * Only the bare page of an institution on the public list, on the canonical
 * route, is indexed. Variants, budget reporters off the list, `/primarie/$cui` (not indexed by its route policy) and the
 * placeholder served past the SSR deadline (a 503) get `noindex,follow`.
 */
export function buildEntityRouteHead({ contract, locale: requestLocale, isStateVariant, showsBudget, search, now = new Date() }: EntityRouteHeadInput) {
  const namesPeriod = ['year', 'period', 'month', 'quarter'].some((key) => search?.[key] !== undefined);
  const locale: SeoLocale = (requestLocale ?? contract.localeSearchContext.lang) === "en" ? "en" : "ro";
  const siteUrl = contract.requestOrigin ?? getSiteUrl();
  const snapshot = contract.seoSnapshot ?? null;
  const sourceName = snapshot?.name?.trim() || null;
  const path = contract.routePolicy.canonicalPathname;
  const translator = translatorFor(locale, path)

  if (!snapshot || !sourceName) {
    const cui = contract.cui;
    return buildRouteHead({
      siteUrl,
      path,
      locale,
      title: `CUI ${cui} — ${SITE_NAME}`,
      description: translator._(msg`Execuția bugetară a entității publice cu CUI ${cui}, din datele oficiale.`),
      indexable: false,
    });
  }

  // The card fetches its own data. Pin the actual report and never advertise
  // a gross amount for the page's client-side transfer exclusion.
  const { mainCreditorCui, reportType } = snapshot.filterContext;
  const shown = snapshot.defaultReportType;
  // An address that names no report: /primarie opens the aggregated one, /entities the institution's own.
  const onPrimarie = contract.routePolicy.routeId === 'primarie';
  const requestedReport = search?.report_type ?? (onPrimarie ? 'PRINCIPAL_AGGREGATED' : undefined);
  const matchesReport = requestedReport === undefined
    ? reportType === undefined && (snapshot.ownReportType == null || snapshot.ownReportType === shown)
    : requestedReport === shown && (reportType === undefined || reportType === shown);
  const matches = showsBudget && snapshot.cui === contract.cui &&
    search?.transferFilter !== 'no-transfers' &&
    isExecutionReport(shown) && matchesReport &&
    search?.main_creditor_cui === mainCreditorCui &&
    (mainCreditorCui === undefined || canonicalEntityCui(mainCreditorCui) === mainCreditorCui) &&
    (!onPrimarie || snapshot.standsAlone === true || pinnedCityHallScope(requestedReport, mainCreditorCui));
  const part = matches ? sharedBudgetPart({
    ownReport: snapshot.ownReportType, shownReport: shown, mainCreditorCui, spent: snapshot.totalExpenses,
  }) : null;

  const name = formatEntityDisplayName(sourceName, locale);
  const { year, currency } = snapshot.filterContext;
  const title = `${name} — ${translator._(msg`Buget ${year}`)} — ${SITE_NAME}`;
  const subjectWithPlace = nameWithPlace(name, snapshot.countyName, locale);
  // The placeholders keep the name `subject`: it is part of each message's catalogue id.
  const genericSentence = (subject: string) =>
    translator._(msg`${subject}: execuția bugetară în ${year}, veniturile, cheltuielile și evoluția lor, din datele oficiale.`);
  // A partial year covers only the months reported so far: its totals are never quoted as the year's. The page's own
  // rule (`partial-year.ts`): the data's newest complete year, else the calendar.
  const quotable = part === 'whole' && isPlainYearView(snapshot) && !isPartialYear(String(year), 'YEAR', now, snapshot.latestCompleteYear);
  let description: string;
  if (quotable && hasReadNoYearFigures(snapshot)) {
    // The page shows "N/A" for the year: say so, never imply figures it does not have.
    const subject = subjectWithPlace;
    description = translator._(msg`${subject}: fără date de execuție bugetară pentru ${year}.`);
  } else if (quotable && hasYearFigures(snapshot)) {
    const income = formatCompactAmount(snapshot.totalIncome ?? 0, currency, locale);
    const expenses = formatCompactAmount(snapshot.totalExpenses ?? 0, currency, locale);
    const balance = formatCompactAmount(snapshot.budgetBalance ?? 0, currency, locale);
    const withFigures = (subject: string) =>
      translator._(msg`${subject}: execuția bugetară în ${year}, cu venituri de ${income}, cheltuieli de ${expenses} și un sold de ${balance}.`);
    // A search engine cuts at 160 characters: rather than lose a figure's unit, drop the county, then the figures.
    description = withFigures(subjectWithPlace);
    if (description.length > DESCRIPTION_MAX_LENGTH) description = withFigures(name);
    if (description.length > DESCRIPTION_MAX_LENGTH) description = genericSentence(name);
  } else {
    description = genericSentence(subjectWithPlace);
  }

  const indexable = contract.routePolicy.isIndexable && !isStateVariant && !snapshot.unlisted;
  const canonical = localizedPageUrl({ siteUrl, path, locale });
  const entityId = `${localizedPageUrl({ siteUrl, path, locale: "ro" })}#entity`;
  const county = snapshot.countyName?.trim() ? formatEntityDisplayName(snapshot.countyName, locale) : null;

  const jsonLd = indexable
    ? [
        {
          "@context": "https://schema.org",
          "@graph": [
            {
              "@type": "WebPage",
              "@id": canonical,
              url: canonical,
              name: title,
              description,
              inLanguage: locale,
              isPartOf: { "@type": "WebSite", name: SITE_NAME, url: siteUrl },
              about: { "@id": entityId },
              // The source the figures come from, by its official address. An address, not an inline object: Search
              // Console read the inline source as a Dataset item and flagged it (5 Dec 2026). No dateModified, as the
              // API serves no reliable date for the data.
              isBasedOn: FOREXEBUG_REPORTS_URL,
              // Transparenta.eu is the root route's Organization node, named by its @id only.
              publisher: { "@id": siteOrganizationId() },
              breadcrumb: {
                "@type": "BreadcrumbList",
                itemListElement: [
                  { "@type": "ListItem", position: 1, name: translator._(msg`Acasă`), item: localizedPageUrl({ siteUrl, path: "/", locale }) },
                  { "@type": "ListItem", position: 2, name, item: canonical },
                ],
              },
            },
            {
              "@type": schemaOrgTypeForEntity(snapshot.entityType),
              "@id": entityId,
              name,
              legalName: sourceName,
              taxID: contract.cui,
              identifier: { "@type": "PropertyValue", propertyID: "CUI", value: contract.cui },
              ...(county ? { address: { "@type": "PostalAddress", addressRegion: county, addressCountry: "RO" } } : {}),
            },
          ],
        },
      ]
    : [];

  const altOf: Readonly<Record<BudgetPart, () => string>> = {
    whole: () => translator._(msg`${name}: cheltuielile din ${year}`),
    own: () => translator._(msg`${name}: cheltuielile din ${year} (fără instituțiile subordonate)`),
    funder: () => translator._(msg`${name}: cheltuielile din ${year} (un singur finanțator)`),
    both: () => translator._(msg`${name}: cheltuielile din ${year} (un singur finanțator, fără subordonate)`),
  };

  return buildRouteHead({
    siteUrl,
    path,
    locale,
    title,
    description,
    indexable,
    // The share image states the budget; a view that shows other data (contracts, INS, profile) keeps the site's
    // generic image (engine review #3), and so does an institution whose name the card would not show, or a part of its
    // money without figures.
    image: part !== null && isCardName(sourceName, contract.cui) ? {
      url: buildEntityShareImageUrlFromPath({
        siteUrl,
        shareImagePathname: contract.routePolicy.shareImagePathname,
        // English only when the page's URL says so, never by the request's language (owner, 3 Dec 2026).
        context: { ...snapshot.filterContext, reportType: shown ?? undefined, ...(namesPeriod ? {} : { orLastYear: true }), lang: contract.localeSearchContext.lang === "en" ? "en" : undefined },
      }),
      // An empty year gives way to the last one with figures, which only the picture's own read knows: no year is said then.
      alt: !namesPeriod && hasReadNoYearFigures(snapshot) ? translator._(msg`${name}: cheltuielile din buget`) : altOf[part](),
      width: SHARE_IMAGE_WIDTH,
      height: SHARE_IMAGE_HEIGHT,
    } : undefined,
    jsonLd,
    markdownAlternate: true,
  });
}
