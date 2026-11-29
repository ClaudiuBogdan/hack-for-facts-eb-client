import { ExecutionLineItem } from '@/lib/api/entities';
import { getUserLocale } from './utils';
import functionalClassificationsRo from '@/assets/functional-classifications-general-ro.json';
import functionalClassificationsEn from '@/assets/functional-classifications-general-en.json';

interface BudgetNode {
  description: string;
  code?: string;
  children?: BudgetNode[];
}

type FunctionalTree = BudgetNode[];
type ClassificationLocale = 'ro' | 'en';

/** The bundled classification for a locale; the module imports both, so reading one is synchronous. */
const functionalTree = (locale: ClassificationLocale): FunctionalTree =>
  (locale === 'ro' ? functionalClassificationsRo : functionalClassificationsEn) as FunctionalTree;

/** Trim + normalize odd spaces/BOM. */
const tidy = (s: string | null | undefined) =>
  (s ?? '')
    .replace(/\u00A0/g, ' ')
    .replace(/[\u200B-\u200D\u2060]/g, '')
    .replace(/\uFEFF/g, '')
    .trim();

/** First two digits from any code-like string (e.g. "01", "01.02", "01.02.03"). */
const twoDigitPrefix = (codeLike: string | null | undefined): string | null => {
  if (!codeLike) return null;
  const raw = tidy(codeLike).replace(/\.$/, '');
  const m = raw.match(/^(\d{2})/);
  return m ? m[1] : null;
};

/** First two groups from any code-like string (e.g. "01.02" from "01.02" or "01.02.03"). */
const twoGroupPrefix = (codeLike: string | null | undefined): string | null => {
  if (!codeLike) return null;
  const raw = tidy(codeLike).replace(/\.$/, '');
  const m = raw.match(/^(\d{2})\.(\d{2})/);
  return m ? `${m[1]}.${m[2]}` : null;
};

/** Build a prefix→description map by walking the BudgetNode tree. */
const buildChapterMapFromTree = (roots: BudgetNode[]): Map<string, string> => {
  type Entry = { name: string; depth: number; exact: boolean };
  const best = new Map<string, Entry>();

  const visit = (node: BudgetNode, depth: number) => {
    const prefix = node.code ? twoDigitPrefix(node.code) : null;
    if (prefix) {
      const exact = /^\d{2}$/.test(tidy(node.code!)); // prefer exact "NN" nodes
      const name = tidy(node.description) || prefix;

      const existing = best.get(prefix);
      if (!existing) {
        best.set(prefix, { name, depth, exact });
      } else {
        // prefer exact; then shallower depth
        if ((!existing.exact && exact) || (existing.exact === exact && depth < existing.depth)) {
          best.set(prefix, { name, depth, exact });
        }
      }
    }
    if (node.children?.length) {
      for (const child of node.children) visit(child, depth + 1);
    }
  };

  for (const root of roots) visit(root, 0);

  const map = new Map<string, string>();
  best.forEach((v, k) => map.set(k, v.name));
  return map;
};

/** Build a map of income subchapters (NN.MM) to their descriptions. */
const buildIncomeSubchapterMapFromTree = (roots: BudgetNode[]): Map<string, string> => {
  type Entry = { name: string; depth: number; exact: boolean };
  const best = new Map<string, Entry>();

  // „TOTAL VENITURI” in the Romanian classification, „TOTAL REVENUES” in the English one.
  const isIncomeRoot = (s: string) => /VENITURI|REVENUES/i.test(tidy(s));

  const visit = (node: BudgetNode, depth: number) => {
    const code = node.code ? twoGroupPrefix(node.code) : null;
    if (code) {
      const exact = /^\d{2}\.\d{2}$/.test(tidy(node.code!));
      const name = tidy(node.description) || code;

      const prev = best.get(code);
      if (!prev || (!prev.exact && exact) || (prev.exact === exact && depth < prev.depth)) {
        best.set(code, { name, depth, exact });
      }
    }
    if (node.children?.length) {
      for (const child of node.children) visit(child, depth + 1);
    }
  };

  for (const root of roots) {
    if (isIncomeRoot(root.description)) visit(root, 0);
  }

  const map = new Map<string, string>();
  best.forEach((v, k) => map.set(k, v.name));
  return map;
};

/*
 * The chapter names, built once per locale. They were an async query over the same bundled JSON, so the server render
 * (and the first client render) had no names and every chapter read „Neclasificat” (QA SEO-037). Read synchronously, the
 * server and the client name the same chapters on their first render. The locale is read at render time, as
 * `getClassificationName` does, so an English page gets English names.
 */
const chapterMaps = new Map<ClassificationLocale, Map<string, string>>();
const incomeSubchapterMaps = new Map<ClassificationLocale, Map<string, string>>();

const classificationLocale = (): ClassificationLocale => (getUserLocale() === 'ro' ? 'ro' : 'en');

export const getChapterMap = (locale: ClassificationLocale = classificationLocale()): Map<string, string> => {
  let map = chapterMaps.get(locale);
  if (!map) {
    map = buildChapterMapFromTree(functionalTree(locale));
    chapterMaps.set(locale, map);
  }
  return map;
};

export const getIncomeSubchapterMap = (locale: ClassificationLocale = classificationLocale()): Map<string, string> => {
  let map = incomeSubchapterMaps.get(locale);
  if (!map) {
    map = buildIncomeSubchapterMapFromTree(functionalTree(locale));
    incomeSubchapterMaps.set(locale, map);
  }
  return map;
};

/** The `{ data }` shape the query had, so callers stay as they are; the data is always there. */
export const useChapterMap = (): { readonly data: Map<string, string> } => ({ data: getChapterMap() });

export const useIncomeSubchapterMap = (): { readonly data: Map<string, string> } => ({ data: getIncomeSubchapterMap() });

const aggregateByFunctionalCode = (items: readonly ExecutionLineItem[]): Map<string, number> => {
  const functionalGroups = new Map<string, number>();
  for (const item of items ?? []) {
    const fc = item.functionalClassification?.functional_code;
    const prefix = twoDigitPrefix(fc);
    if (!prefix) continue;
    const amount = Number(item.amount) || 0;
    functionalGroups.set(prefix, (functionalGroups.get(prefix) || 0) + amount);
  }
  return functionalGroups;
};

export const getTopFunctionalGroupCodes = (items: readonly ExecutionLineItem[], topN: number = 5): string[] => {
  if (!items?.length) return [];
  const functionalGroups = aggregateByFunctionalCode(items);
  return [...functionalGroups.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, topN)
    .map(([prefix]) => prefix);
};

export const processDataForAnalyticsChart = (
  items: readonly ExecutionLineItem[],
  topN: number = 6
): { name: string; value: number }[] => {
  const chapterMap = getChapterMap();
  const functionalGroups = aggregateByFunctionalCode(items);

  const sorted = Array.from(functionalGroups.entries(), ([prefix, value]) => ({
    name: chapterMap.get(prefix) || `Capitol ${prefix}`,
    value,
  })).sort((a, b) => b.value - a.value);

  if (sorted.length > topN) {
    const top = sorted.slice(0, topN);
    const otherValue = sorted.slice(topN).reduce((acc, cur) => acc + cur.value, 0);
    return [...top, { name: 'Other', value: otherValue }];
  }
  return sorted;
};
