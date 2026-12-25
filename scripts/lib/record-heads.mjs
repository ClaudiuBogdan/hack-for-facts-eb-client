// What a record page owes a search engine when the API fails (GSC-001):
// - every read fails: a 503, or the head it has when the API answers;
// - one read fails: the head it has when every read answers. What one failed read may do beside that is listed here, each
//   with its reason. A read that is not listed and takes a page down, renames it or closes it to the index is a fault.

import { setTimeout as sleep } from "node:timers/promises";

/** The page has nothing to be named by, or its place in the index cannot be told: an error, which passes. */
const MAY_FAIL = {
  "/api/v1/elections/events/lookup": "names the election",
  ElectionContest: "names the contest",
  ElectionsPlaceIdentity: "names the place",
  StatisticsDatasetTier0: "names the INS set",
  StatisticsTerritoryHub: "names the territory",
  PublicEnterpriseProfile: "names the enterprise",
  ProcurementContractAward: "is the award",
  ProcurementDaPurchase: "is the purchase",
  AnalyticsNames: "names the category",
  CompanyProfile: { only: ["/companies/1590082"], reason: "is the company; on a supplier's page the label names the firm" },
  LegalActDetail: "is the act",
  NgoOrganization: "is the organisation",
  NgoRegistryProfile: "is the registry's record",
  ParliamentBill: "is the bill",
  ParliamentMember: "is the member",
  ParliamentVote: "is the vote",
  GetEntityMetadata: "names the institution",
  GetEntityBudget: "is the institution's budget, the page's own error by decision (GSC-001, 24 December 2026)",
  GetEntityLineItems: "is the city hall's budget by chapter, the page's own error by the same decision",
  ProcurementSupplierFigures: {
    only: ["/procurement/suppliers/34378400"],
    reason: "says how the API answers for the code, which the page's name and robots line follow; the clients of the period say it too",
  },
  ProcurementSupplierAwardsAny: "decides the robots line of a firm with no direct purchase",
  AllFunctionalClassifications: { only: ["/classifications/functional/65.06.01"], reason: "names a code the site's own list does not hold" },
  AllEconomicClassifications: { only: ["/classifications/economic/20.04.01"], reason: "names a code the site's own list does not hold" },
};

/** The page keeps its place and its address under another true name. */
const MAY_RENAME = {
  CompanyProfile: "the firm goes by its label, which spells it another way (Omv Petrom, OMV Petrom)",
};

/** The page may leave the index while the read fails. */
const MAY_CLOSE = {
  LegalActAccess: "decides the act's robots line, `noindex` until it is read",
};

/** The reason, when the read is listed: for every page, or for the pages it names (`only`). */
function listed(list, operation, path) {
  const entry = list[operation];
  if (entry === undefined || typeof entry === "string") return entry;
  return entry.only.includes(path) ? entry.reason : undefined;
}

/** What a search engine or a chat app keeps of a page. The canonical without its origin, a port of this run's own. */
export function headOf(html) {
  const head = html.split("</head>")[0];
  const tag = (pattern) => pattern.exec(head)?.[1];
  return {
    title: tag(/<title[^>]*>([^<]*)<\/title>/u),
    canonical: tag(/<link rel="canonical" href="https?:\/\/[^/"]+([^"]*)"/u),
    robots: tag(/<meta name="robots" content="([^"]*)"/u),
  };
}

const said = (page) => JSON.stringify({ status: page?.status, title: page?.title, canonical: page?.canonical, robots: page?.robots });

/**
 * A page that was late (503) in a burst on a server just started did what it owes; what counts is that it passes. It is asked
 * again by itself, a few times, and the last answer stands.
 */
export async function askAgainIfLate(page, ask, { tries = 3, waitMs = 3_000 } = {}) {
  let last = page;
  for (let attempt = 0; last?.status === 503 && attempt < tries; attempt += 1) {
    await sleep(waitMs);
    last = await ask();
  }
  return last;
}

/** A record the API has, read with every read answering: anything but a 200 checks nothing. */
export function readFault(path, page) {
  return page?.status === 200 ? null : `${path}: HTTP ${page?.status ?? "none"} with the API answering, expected 200`;
}

/** With the API down a page is an error that passes, or it needs no read and says what it says when the API answers. */
export function apiDownFault(path, page, whole) {
  return page?.status >= 500 || said(page) === said(whole) ? null : `${path}: with the API down ${said(page)}, with it read ${said(whole)}`;
}

/** A page with one read failing, against the same page with every read answering. */
export function oneReadFault(path, operation, page, whole) {
  if (page.status !== 200) {
    return page.status >= 500 && listed(MAY_FAIL, operation, path) ? null : `${path}: HTTP ${page.status} because ${operation} failed, a read the page can do without`;
  }
  const same = page.robots === whole.robots && page.canonical === whole.canonical;
  if (!same && !listed(MAY_CLOSE, operation, path)) return `${path}: without ${operation} ${said(page)}, whole ${said(whole)}`;
  if (page.title !== whole.title && !listed(MAY_RENAME, operation, path) && !listed(MAY_CLOSE, operation, path)) {
    return `${path}: without ${operation} the title is "${page.title}", whole "${whole.title}"`;
  }
  return null;
}
