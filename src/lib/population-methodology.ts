import { i18n } from '@lingui/core';
import { msg } from '@lingui/core/macro';
import { stringifyAppSearch } from '@/lib/router-search-codec';

/** Our page for INS table POP107D (population by domicile at 1 January), the series per-capita figures divide by. */
export const POPULATION_DATASET_PATH = '/ins/seturi/POP107D';
/**
 * The same page as a full address, for what leaves the site (exported files and images). A fixed public origin:
 * the server and the browser render the same text, and the address works wherever the file is opened.
 */
export const POPULATION_SOURCE_URL = `https://transparenta.eu${POPULATION_DATASET_PATH}`;
/** Dataset-level methodology, not a claim about an individual result's inputs. */
export const POPULATION_METHODOLOGY = msg`Population methodology: Bucharest sector figures for 2020 are provisional INS data (January 1 domicile population). Bucharest city uses a separate series. Missing years use the latest verified earlier population of the same territory and measure, with its original source year retained. Years without an earlier observation remain unavailable.`;

const INS_HOST = /(^|\.)insse\.ro$/i;

/**
 * Where a population source link should go: INS's POP107D table opens our dataset page in the same tab, on the
 * figure's own place when `territory` names it (the page's `teritoriu` value, e.g. `siruta:54975`); any other
 * source (a reviewed sector publication, another table) keeps its own address and opens in a new tab.
 */
export function populationSourceLink(
  sourceUrl: string,
  territory?: string | null,
): { readonly href: string; readonly external: boolean } {
  try {
    const url = new URL(sourceUrl);
    if (INS_HOST.test(url.hostname) && /\bPOP107D\b/i.test(url.pathname + url.search)) {
      const search = territory ? stringifyAppSearch({ teritoriu: territory }) : '';
      return { href: `${POPULATION_DATASET_PATH}${search}`, external: false };
    }
  } catch {
    // Not an absolute address: leave it as it is.
  }
  return { href: sourceUrl, external: true };
}

/** One source reference per exported artifact; no changes to numeric data rows. */
export function populationMethodologyReference(): string {
  return `${i18n._(POPULATION_METHODOLOGY)} ${POPULATION_SOURCE_URL}`;
}
