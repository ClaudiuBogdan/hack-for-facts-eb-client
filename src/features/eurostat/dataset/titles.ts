import type { TranslationMetadata } from './translation'

/** Unofficial translations of specific revisions. A changed source title always falls back to English. */
const TITLES = new Map<string, { original: string; ro: string }>([
  [
    'AACT_ALI01',
    {
      original: 'Agricultural labour input statistics - absolute figures (thousand annual work units)',
      ro: 'Forța de muncă în agricultură – valori absolute (mii de unități anuale de muncă)',
    },
  ],
  [
    'AACT_ALI01_R',
    {
      original: 'Agricultural labour input statistics by NUTS 2 region - absolute figures (thousand annual work units)',
      ro: 'Forța de muncă în agricultură pe regiuni NUTS 2 – valori absolute (mii de unități anuale de muncă)',
    },
  ],
  [
    'AACT_ALI02',
    { original: 'Agricultural labour input statistics - indices', ro: 'Forța de muncă în agricultură – indici' },
  ],
  [
    'AACT_ALI02_R',
    {
      original: 'Agricultural labour input statistics by NUTS 2 region - indices',
      ro: 'Forța de muncă în agricultură pe regiuni NUTS 2 – indici',
    },
  ],
  [
    'AACT_EAA01',
    {
      original: 'Economic accounts for agriculture - values at current prices',
      ro: 'Conturile economice ale agriculturii – valori în prețuri curente',
    },
  ],
  [
    'AACT_EAA01_R',
    {
      original: 'Economic accounts for agriculture by NUTS 2 region - values at current prices',
      ro: 'Conturile economice ale agriculturii pe regiuni NUTS 2 – valori în prețuri curente',
    },
  ],
  [
    'AACT_EAA01_R_H',
    {
      original: 'Economic accounts for agriculture by NUTS 2 region (1973-2012)',
      ro: 'Conturile economice ale agriculturii pe regiuni NUTS 2 (1973–2012)',
    },
  ],
  [
    'AACT_EAA02',
    {
      original: 'Economic accounts for agriculture - values at n-1 prices',
      ro: 'Conturile economice ale agriculturii – valori în prețurile anului precedent',
    },
  ],
  [
    'AACT_EAA02_R',
    {
      original: 'Economic accounts for agriculture by NUTS 2 region - values at n-1 prices',
      ro: 'Conturile economice ale agriculturii pe regiuni NUTS 2 – valori în prețurile anului precedent',
    },
  ],
  [
    'AACT_EAA03',
    {
      original: 'Economic accounts for agriculture - values at reference year prices',
      ro: 'Conturile economice ale agriculturii – valori în prețurile anului de referință',
    },
  ],
  [
    'AACT_EAA04',
    {
      original: 'Economic accounts for agriculture - values at real prices',
      ro: 'Conturile economice ale agriculturii – valori în prețuri reale',
    },
  ],
  [
    'AACT_EAA05',
    {
      original: 'Economic accounts for agriculture - indices (volume, price, values)',
      ro: 'Conturile economice ale agriculturii – indici de volum, preț și valoare',
    },
  ],
  [
    'AACT_EAA05_R',
    {
      original: 'Economic accounts for agriculture by NUTS 2 region - indices (volume, price, values)',
      ro: 'Conturile economice ale agriculturii pe regiuni NUTS 2 – indici de volum, preț și valoare',
    },
  ],
  [
    'AACT_EAA06',
    {
      original: 'Economic accounts for agriculture - agricultural income indicators',
      ro: 'Conturile economice ale agriculturii – indicatori ai venitului agricol',
    },
  ],
  [
    'AACT_UV01',
    { original: 'Unit values at basic prices (1980-2018)', ro: 'Valori unitare la prețuri de bază (1980–2018)' },
  ],
  [
    'AACT_UV02',
    {
      original: 'Unit values at producer prices (1980-2018)',
      ro: 'Valori unitare la prețurile producătorului (1980–2018)',
    },
  ],
  [
    'AACT_UV03',
    {
      original: 'Unit values - quantities (thousand tonnes) (1980-2018)',
      ro: 'Valori unitare – cantități în mii de tone (1980–2018)',
    },
  ],
  [
    'ACF_D_EQ',
    {
      original: 'Success rate in obtaining equity finance, by sources, type of enterprise and NACE Rev. 2 (2007-2010)',
      ro: 'Rata de succes în obținerea finanțării prin capital propriu, după sursă, tipul întreprinderii și activitatea NACE Rev. 2 (2007–2010)',
    },
  ],
  [
    'ACF_D_EQ1',
    {
      original:
        'Reasons for partial success or lack of success in obtaining equity finance, by type of enterprise and NACE Rev. 2 (2007-2010)',
      ro: 'Motivele obținerii parțiale sau ale neobținerii finanțării prin capital propriu, după tipul întreprinderii și activitatea NACE Rev. 2 (2007–2010)',
    },
  ],
  [
    'ACF_D_LO',
    {
      original: 'Success rate in obtaining loan finance by sources, type of enterprise and NACE Rev. 2 (2007-2010)',
      ro: 'Rata de succes în obținerea creditelor, după sursă, tipul întreprinderii și activitatea NACE Rev. 2 (2007–2010)',
    },
  ],
  [
    'ACF_D_LO1',
    {
      original:
        'Reasons for partial success or lack of success in obtaining loan finance, by type of enterprise and NACE Rev. 2 (2007-2010)',
      ro: 'Motivele obținerii parțiale sau ale neobținerii creditelor, după tipul întreprinderii și activitatea NACE Rev. 2 (2007–2010)',
    },
  ],
  [
    'ACF_D_OTH',
    {
      original:
        'Success rate in obtaining other types of finance, by sources, type of enterprise and NACE Rev. 2 (2007-2010)',
      ro: 'Rata de succes în obținerea altor tipuri de finanțare, după sursă, tipul întreprinderii și activitatea NACE Rev. 2 (2007–2010)',
    },
  ],
  [
    'ACF_D_REA',
    {
      original: 'Reasons for choosing a bank for loan finance, by type of enterprise and NACE Rev. 2 (2007-2010)',
      ro: 'Motivele alegerii unei bănci pentru creditare, după tipul întreprinderii și activitatea NACE Rev. 2 (2007–2010)',
    },
  ],
  [
    'ACF_P_CH',
    {
      original: 'Perception of the changes between 2007 and 2010, by type of enterprise and NACE Rev. 2 (2010)',
      ro: 'Percepția schimbărilor din perioada 2007–2010, după tipul întreprinderii și activitatea NACE Rev. 2 (2010)',
    },
  ],
  [
    'ACF_P_FA',
    {
      original:
        'Factors, likely limiting business growth between 2011 and 2013, by type of enterprise and NACE Rev. 2 (2010)',
      ro: 'Factori care ar putea limita creșterea întreprinderilor în perioada 2011–2013, după tipul întreprinderii și activitatea NACE Rev. 2 (2010)',
    },
  ],
  [
    'DEMO_GIND',
    {
      original: 'Population change - Demographic balance and crude rates at national level',
      ro: 'Evoluția populației – bilanț demografic și rate brute la nivel național',
    },
  ],
  ['DEMO_MLEXPEC', { original: 'Life expectancy by age and sex', ro: 'Speranța de viață după vârstă și sex' }],
  [
    'DEMO_PJAN',
    { original: 'Population on 1 January by age and sex', ro: 'Populația la 1 ianuarie după vârstă și sex' },
  ],
  [
    'GOV_10A_EXP',
    {
      original: 'General government expenditure by function (COFOG)',
      ro: 'Cheltuielile administrațiilor publice pe funcții (COFOG)',
    },
  ],
  [
    'GOV_10A_MAIN',
    {
      original: 'Government revenue, expenditure and main aggregates',
      ro: 'Veniturile, cheltuielile și principalele agregate ale administrațiilor publice',
    },
  ],
  [
    'GOV_10A_TAXAG',
    { original: 'Main national accounts tax aggregates', ro: 'Principalele agregate fiscale din conturile naționale' },
  ],
  [
    'GOV_10DD_EDPT1',
    {
      original: 'Government deficit/surplus, debt and associated data',
      ro: 'Deficitul sau excedentul public, datoria publică și datele conexe',
    },
  ],
  ['HLTH_SHA11_HP', { original: 'Health care expenditure by provider', ro: 'Cheltuieli de sănătate după furnizor' }],
  [
    'ILC_PEPS01N',
    {
      original: 'Persons at risk of poverty or social exclusion by age and sex',
      ro: 'Persoane expuse riscului de sărăcie sau excluziune socială, după vârstă și sex',
    },
  ],
  [
    'NAMA_10_GDP',
    {
      original: 'Gross domestic product (GDP) and main components (output, expenditure and income) - annual data',
      ro: 'Produsul intern brut (PIB) și principalele componente (producție, cheltuieli și venituri) – date anuale',
    },
  ],
  [
    'NAMA_10_PC',
    {
      original: 'Gross domestic product (GDP) and main components per capita - annual data',
      ro: 'Produsul intern brut (PIB) și principalele componente pe locuitor – date anuale',
    },
  ],
  [
    'PRC_HICP_MANR',
    {
      original: 'HICP - monthly data (annual rate of change) (1997-2025)',
      ro: 'Indicele armonizat al prețurilor de consum (IAPC) – date lunare, variație anuală (1997–2025)',
    },
  ],
  [
    'PRC_HRI_DWE_M',
    {
      original: 'Housing rental index by type of dwelling - monthly data',
      ro: 'Indicele chiriilor după tipul locuinței – date lunare',
    },
  ],
  [
    'SPR_EXP_PENS',
    {
      original: 'Expenditure on pensions by type of pension and means-testing',
      ro: 'Cheltuieli cu pensiile, după tipul pensiei și condiționarea de nivelul resurselor',
    },
  ],
  [
    'SPR_PNS_BEN',
    {
      original: 'Pension beneficiaries by type of pension, sex and means-testing',
      ro: 'Beneficiari de pensii, după tipul pensiei, sex și condiționarea de nivelul resurselor',
    },
  ],
  ['TEC00114', { original: 'GDP per capita in PPS', ro: 'PIB pe locuitor în standarde ale puterii de cumpărare' }],
  [
    'TEC00118',
    { original: 'HICP - inflation rate', ro: 'Indicele armonizat al prețurilor de consum (IAPC) – rata inflației' },
  ],
  ['TEICP000', { original: 'HICP - all items', ro: 'Indicele armonizat al prețurilor de consum (IAPC) – total' }],
  [
    'TPS00103',
    { original: 'Expenditure on pensions as percentage of GDP', ro: 'Cheltuieli cu pensiile ca procent din PIB' },
  ],
  [
    'UNE_RT_A',
    { original: 'Unemployment by sex and age - annual data', ro: 'Șomajul după sex și vârstă – date anuale' },
  ],
  [
    'UNE_RT_M',
    { original: 'Unemployment by sex and age - monthly data', ro: 'Șomajul după sex și vârstă – date lunare' },
  ],
  [
    'YTH_EMPL_140',
    {
      original: 'Youth unemployment ratio by NUTS 2 region',
      ro: 'Ponderea șomerilor în populația tânără pe regiuni NUTS 2',
    },
  ],
])

export function datasetTitle(
  { code, title, metadata }: { readonly code: string; readonly title: string; readonly metadata?: TranslationMetadata },
  locale: string
): string {
  if (locale === 'ro' && metadata?.unofficialRo) return metadata.unofficialRo.title
  const entry = TITLES.get(code)
  return locale === 'ro' && entry?.original === title ? entry.ro : title
}

const titleKey = (title: string) =>
  title
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
const byTitle = new Map(Array.from(TITLES, ([code, { ro }]) => [titleKey(ro), code]))

/** A pasted title can include years and punctuation. Match it before interpreting chart filters. */
export function translatedCode(query: string) {
  return byTitle.get(titleKey(query))
}
