import { i18n } from '@lingui/core';
import { msg } from '@lingui/core/macro';
import { insTempoDatasetUrl } from '@/features/statistics/lib/ins-tempo';
import { clientSourceUrl, isOutsideDataApiUrl } from '@/lib/outside-source-url';

/** Our page for INS table POP107D (population by domicile at 1 January), the series per-capita figures divide by. */
export const POPULATION_DATASET_PATH = '/ins/seturi/POP107D';
/**
 * The same page as a full address, for what leaves the site (exported files and images). A fixed public origin:
 * the server and the browser render the same text, and the address works wherever the file is opened.
 */
export const POPULATION_SOURCE_URL = `https://transparenta.eu${POPULATION_DATASET_PATH}`;
/** Dataset-level methodology, not a claim about an individual result's inputs. */
export const POPULATION_METHODOLOGY = msg`Population methodology: Bucharest sector figures for 2020 are provisional INS data (January 1 domicile population). Bucharest city uses a separate series. Missing years use the latest verified earlier population of the same territory and measure, with its original source year retained. Years without an earlier observation remain unavailable.`;

const INS_HOST = /(^|\.)insse\.ro\.*$/i;
/** A TEMPO table code: three letters, three digits, an optional letter (POP107D, ACC101B). */
const INS_TABLE = /^[A-Z]{3}\d{3}[A-Z]?$/i;

function parseUrl(value: string): URL | null {
  try {
    return new URL(value.startsWith('//') ? `http:${value}` : value);
  } catch {
    return null;
  }
}

/** The table an INS address names: in the matrix API's path, or as a TEMPO page's `ind`. */
function insTableOf(url: URL): string | null {
  const code = url.pathname.match(/\/tempo-ins\/matrix\/([A-Za-z0-9]+)/i)?.[1] ?? url.searchParams.get('ind');
  return code && INS_TABLE.test(code) ? code.toUpperCase() : null;
}

/**
 * The population source's address as the data keeps it (owner, 5 Dec 2026: an outside API is never shown). INS's
 * matrix API becomes the table's TEMPO page; any other outside API, null (the page names INS). A page or a document
 * stays as it is. The population schema applies it, so the query cache (and the HTML that carries it) never holds
 * the API address.
 */
export function populationSourceWebUrl(sourceUrl: string | null | undefined): string | null {
  const trimmed = sourceUrl?.trim();
  if (!trimmed) return null;
  const url = parseUrl(trimmed.replace(/\\/g, '/'));
  if (url && INS_HOST.test(url.hostname) && isOutsideDataApiUrl(trimmed)) {
    const table = insTableOf(url);
    return table ? insTempoDatasetUrl(table, 'ro') : null;
  }
  return clientSourceUrl(trimmed);
}

/**
 * The population metadata as the cache keeps it: the address cleaned by {@link populationSourceWebUrl}, and
 * `sourceWithheld` when a source was named but its address is an API. The badge then says "INS source" as text; with
 * no source at all it says the figure is a sum of local populations.
 */
export function withPopulationSourceWebUrl<T extends { readonly sourceUrl: string | null }>(
  metadata: T,
): Omit<T, 'sourceUrl'> & { readonly sourceUrl: string | null; readonly sourceWithheld?: true } {
  const sourceUrl = populationSourceWebUrl(metadata.sourceUrl);
  return { ...metadata, sourceUrl, ...(metadata.sourceUrl && !sourceUrl ? { sourceWithheld: true as const } : {}) };
}

/**
 * Where a population source link should go: INS's POP107D table opens our dataset page in the same tab, on the
 * figure's own place when `territory` names it (the page's `teritoriu` value, e.g. `siruta:54975`); another INS
 * table opens its TEMPO page in the page's language; any other page or document (a reviewed sector publication)
 * keeps its own address. All of these open in a new tab except our own page. An outside API gives null: the page
 * names INS without a link.
 */
export function populationSourceLink(
  sourceUrl: string,
  territory?: string | null,
  /** The page's language from its address: an English reader stays in English (`lang=en`); Romanian is the default. */
  lang?: 'en' | 'ro',
): { readonly href: string; readonly external: boolean } | null {
  const web = populationSourceWebUrl(sourceUrl);
  if (!web) return null;
  const url = parseUrl(web);
  const table = url && INS_HOST.test(url.hostname) ? insTableOf(url) : null;
  if (table === 'POP107D') {
    // A plain query, not the router's search codec: this module is read by the chart and map code, whose tests mock
    // the router. The value is a `siruta:<digits>` key, which the codec writes the same way.
    const query = new URLSearchParams({ ...(territory ? { teritoriu: territory } : {}), ...(lang === 'en' ? { lang } : {}) });
    const search = query.toString() ? `?${query}` : '';
    return { href: `${POPULATION_DATASET_PATH}${search}`, external: false };
  }
  if (table) return { href: insTempoDatasetUrl(table, lang ?? 'ro'), external: true };
  return { href: web, external: true };
}

/** One source reference per exported artifact; no changes to numeric data rows. */
export function populationMethodologyReference(): string {
  return `${i18n._(POPULATION_METHODOLOGY)} ${POPULATION_SOURCE_URL}`;
}
