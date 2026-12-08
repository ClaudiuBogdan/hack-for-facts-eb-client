import { NAMED_LINES, type Line } from './lines'
import { familiesOfForm } from './party-families'

// Normalized ballot spellings supplementing the full list names in lines.ts.
const LOCAL_LINES: Readonly<Record<string, Line | undefined>> = {
  PSD: 'psd', PNL: 'pnl', PD: 'pd', PDL: 'pdl', PLD: 'pld', USL: 'usl', USR: 'usr', UDMR: 'udmr', ALDE: 'alde',
  PMP: 'pmp', AUR: 'aur', PRM: 'prm', PUR: 'pur', PDSR: 'pdsr', FSN: 'fsn', FDSN: 'fdsn', CDR: 'cdr',
  PUNR: 'punr', PSM: 'psm', PDAR: 'pdar', APR: 'apr', REPER: 'reper', POT: 'pot', 'PP DD': 'ppdd', 'PNG CD': 'pngcd',
  'PRO ROMANIA': 'pro', 'ALIANTA DA PNL PD': 'da', 'ALIANTA D A PNL PD': 'da', 'PD L': 'pdl', 'PARTIDUL LIBERAL DEMOCRAT': 'pld',
}
export const localLineByName = (name: string) => LOCAL_LINES[name]

// Standalone parties outside the Partide palette, matched to their ballot name / actor key.
const LOCAL_PARTY_ALIASES: Readonly<Record<string, readonly string[]>> = {
  'uniunea-nationala-pentru-progresul-romaniei': ['unpr'],
  'partidul-conservator': ['pc'],
  'partidul-ecologist-roman': ['per'],
  'partidul-national-taranesc-crestin-democrat': ['pntcd'],
  // Partidul Puterii Umaniste (social-liberal) is the same party under its earlier name.
  'partidul-umanist-social-liberal': ['pusl', 'partidul-puterii-umaniste-social-liberal'],
  'partidul-civic-maghiar': ['pcm', 'partidul-civic-maghiar-magyar-polgari-part'],
  'partidul-popular-maghiar-din-transilvania': ['ppmt'],
  'partidul-sanatate-educatie-natura-sustenabilitate': ['sens'],
  'uniunea-independenta-pentru-sighisoara': ['uips', 'partidul-uniunea-independenta-pentru-sighisoara'],
  'partidul-libertate-unitate-si-solidaritate': ['plus'],
  ari: [],
  'forta-dreptei': [],
  'forta-civica': [],
}
const PARTY_BY_KEY = new Map(Object.entries(LOCAL_PARTY_ALIASES).flatMap(([key, aliases]) => [key, ...aliases].map((alias) => [alias, key] as const)))
export const localPartyByKey = (key: string) => PARTY_BY_KEY.get(key)

const CHART_FAMILIES = new Map<Line, readonly string[]>(NAMED_LINES.map((line) => [line, familiesOfForm(line)]))

// Partide also names members without a family curve of their own (partide-notes.ts).
const OTHER_MEMBERS: Readonly<Partial<Record<Line, readonly string[]>>> = {
  pdsr2000: ['pur', 'party:partidul-social-democrat-roman'], psdpur: ['pur'], psdpc: ['party:partidul-conservator'],
  psdunprpc: ['party:uniunea-nationala-pentru-progresul-romaniei', 'party:partidul-conservator'],
  usd: ['party:partidul-social-democrat-roman'], ard: ['pld', 'party:forta-civica', 'party:partidul-national-taranesc-crestin-democrat'],
  adu: ['usr', 'pmp', 'party:forta-dreptei'],
}

const USR_PLUS_MEMBERS = ['usr', 'party:partidul-libertate-unitate-si-solidaritate'] as const
// PCM (MPP) and PPMT (EMNP) stood together from 2016 and merged into the Alianța Maghiară din Transilvania party (final 1 Nov 2022).
const HUNGARIAN_CIVIC_MEMBERS = ['party:partidul-civic-maghiar', 'party:partidul-popular-maghiar-din-transilvania'] as const

// Exact normalized local ballot names. The members are printed on the lists in the local 2024
// fixtures or named in the Hartă history spec (Dolj and Buzău). Keep each list's own flow key.
// An unreviewed name containing a party acronym is insufficient to identify its members.
const MEMBERS_BY_NAME: Readonly<Record<string, readonly string[]>> = {
  'PSD ALDE DOLJ': ['psd', 'alde'],
  'ALIANTA ELECTORALA PSD ALDE DOLJ': ['psd', 'alde'],
  'ALIANTA PSD PRO BUZAU': ['psd', 'pro'],
  'ALIANTA PNL USR PLUS': ['pnl', ...USR_PLUS_MEMBERS],
  'ALIANTA PENTRU INTORSURA BUZAULUI USR PNL': ['usr', 'pnl'],
  'ALIANTA TIMISOARA UNITA USR PMP FORTA DREPTEI UDMR': ['usr', 'pmp', 'party:forta-dreptei', 'udmr'],
  'ALIANTA UNITI PENTRU FLORESTI USR ARI': ['usr', 'party:ari'],
  'ALIANTA DREAPTA UNITA USR FORTA DREPTEI': ['usr', 'party:forta-dreptei'],
  'ALIANTA DREAPTA UNITA USR PMP': ['usr', 'pmp'],
  'ALIANTA PMP FORTA DREPTEI': ['pmp', 'party:forta-dreptei'],
  'ALIANTA ELECTORALA PNL PRO ROMANIA': ['pnl', 'pro'],
  'ALIANTA ELECTORALA PSD PRO ROMANIA': ['psd', 'pro'],
  'ALIANTA ELECTORALA PSD PUSL': ['psd', 'party:partidul-umanist-social-liberal'],
  'ALIANTA ELECTORALA PNL PUSL': ['pnl', 'party:partidul-umanist-social-liberal'],
  'ALIANTA PUSL PRO ROMANIA': ['party:partidul-umanist-social-liberal', 'pro'],
  'ALIANTA ELECTORALA PARTIDUL SOCIAL DEMOCRAT PARTIDUL VERDE': ['psd', 'party:partidul-verde'],
  'ALIANTA ELECTORALA UIPS FORTA DREPTEI': ['party:uniunea-independenta-pentru-sighisoara', 'party:forta-dreptei'],
  'ALIANTA MISCAREA NOI PLOIESTENII REPER': ['party:partidul-miscarea-noi-ploiestenii', 'reper'],
  'ALIANTA USR SENS': ['usr', 'party:partidul-sanatate-educatie-natura-sustenabilitate'],
  // Printed-member ballot names from the 2016 and 2020 local mayor tables.
  'PSD PRO ROMANIA': ['psd', 'pro'],
  'ALIANTA PSD PRO RAMNICU SARAT': ['psd', 'pro'],
  'ALIANTA ELECTORALA PSD ALDE': ['psd', 'alde'],
  'ALIANTA ELECTORALA PSD ALDE CARLOGANI': ['psd', 'alde'],
  'ALIANTA ELECTORALA PSD ALDE MILCOV': ['psd', 'alde'],
  'ALIANTA ELECTORALA PSD ALDE SPRANCENATA': ['psd', 'alde'],
  'ALIANTA ELECTORALA PSD ALDE PENTRU BUDESTI': ['psd', 'alde'],
  'ALIANTA ELECTORALA ALDE PSD PENTRU LIVEZILE': ['psd', 'alde'],
  'ALIANTA ELECTORALA ALDE PSD PENTRU ROMULI': ['psd', 'alde'],
  'ALIANTA ELECTORALA ALDE PSD PENTRU SINMIHAIU DE CIMPIE': ['psd', 'alde'],
  'ALIANTA ELECTORALA SOCIAL LIBERALA PSD ALDE BRAN': ['psd', 'alde'],
  'ALIANTA SOCIAL LIBERALA PSD ALDE': ['psd', 'alde'],
  'ALIANTA PNL USR OLTENITA': ['pnl', 'usr'],
  'ALIANTA PARTIDUL NATIONAL LIBERAL UNIUNEA SALVATI ROMANIA PARTIDUL LIBERTATE UNITATE SI SOLIDARITATE PNL USR PLUS': ['pnl', ...USR_PLUS_MEMBERS],
  'ALIANTA UNIUNEA SALVATI ROMANIA PARTIDUL LIBERTATE UNITATE SI SOLIDARITATE ALIANTA USR PLUS': USR_PLUS_MEMBERS,
  'ALIANTA USR PLUS BRAILA': USR_PLUS_MEMBERS,
  'ALIANTA ELECTORALA PSD UNPR': ['psd', 'party:uniunea-nationala-pentru-progresul-romaniei'],
}

// Alliances whose ballot names hide their members, researched for the owner on 8 December 2026. Each holds only for the
// local edition its sources cover (ballot dates starting with one of `dates`). Sources are in the Hartă notes
// (harta-notes.ts); CMM, PRO Caraș-Severin and ASL rest on press reports only.
const EDITION_2016 = ['2016-'] as const
const EDITION_2020 = ['2020-', '2021-'] as const
const RESEARCHED_MEMBERS: Readonly<Record<string, { readonly members: readonly string[]; readonly dates: readonly string[] }>> = {
  'ALIANTA ELECTORALA COALITIA PENTRU MARAMURES CMM': { members: ['psd', 'party:partidul-national-taranesc-crestin-democrat', 'party:partidul-umanist-social-liberal'], dates: EDITION_2020 },
  'PRO CARAS SEVERIN': { members: ['psd', 'pro', 'alde'], dates: EDITION_2020 },
  'ALIANTA SOCIAL LIBERALA': { members: ['psd', 'alde'], dates: EDITION_2020 },
  'ALIANTA ELECTORALA MPP EMNP': { members: HUNGARIAN_CIVIC_MEMBERS, dates: EDITION_2016 },
  'ALIANTA MAGHIARA DIN TRANSILVANIA': { members: HUNGARIAN_CIVIC_MEMBERS, dates: EDITION_2020 },
  'ALIANTA MAGHIARA DIN TRANSILVANIA ERDELYI MAGYAR SZOVETSEG AMT EMSZ': { members: HUNGARIAN_CIVIC_MEMBERS, dates: EDITION_2020 },
  // The merged party since 1 November 2022.
  'ALIANTA MAGHIARA DIN TRANSILVANIA ERDELYI MAGYAR SZOVETSEG': { members: HUNGARIAN_CIVIC_MEMBERS, dates: ['2024-'] },
}

function listMembers(name: string, ballotDate: string): readonly string[] {
  const researched = RESEARCHED_MEMBERS[name]
  if (researched) return researched.dates.some((prefix) => ballotDate.startsWith(prefix)) ? researched.members : []
  return MEMBERS_BY_NAME[name] ?? []
}

// PDL and PNL approved their merger at the joint congress on 26 July 2014.
const PDL_PNL_MERGER_DATE = '2014-07-26'

export function localPartyFamilies(line: Line, name: string, ballotDate: string): readonly string[] {
  const chart = CHART_FAMILIES.get(line)
  // PNL stood separately from PD before the merger. In Partide, CDR represented PNL in 1996 only.
  const historical = line === 'pnl' ? ['pnl'] : line === 'cdr' && !ballotDate.startsWith('1996-') ? ['cdr'] : chart
  const members = line === 'other' ? listMembers(name, ballotDate) : [...(historical?.length ? historical : [line]), ...(OTHER_MEMBERS[line] ?? [])]
  // PDL brought both PD and PLD into PNL in 2014, including when PNL later stood in an alliance.
  return ballotDate >= PDL_PNL_MERGER_DATE && members.includes('pnl') ? [...members, 'pd', 'pld'] : members
}
