import { NAMED_LINES, type Line } from './lines'
import { carriesConservativeFamily, familiesOfForm, PC_FAMILY } from './party-families'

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
  usl: [PC_FAMILY],
  pdsr2000: ['pur', 'party:partidul-social-democrat-roman'], psdpur: ['pur'], psdpc: [PC_FAMILY],
  psdunprpc: ['party:uniunea-nationala-pentru-progresul-romaniei', PC_FAMILY],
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
  // The 2012 local ballots print the members. Keep each alliance's own flow key.
  'ALIANTA ELECTORALA PSD PNL VALCEA': ['psd', 'pnl'],
  'ALIANTA ELECTORALA PSD PNL MEHEDINTI': ['psd', 'pnl'],
  'ALIANTA ELECTORALA PARTIDUL SOCIAL DEMOCRAT PARTIDUL NATIONAL LIBERAL': ['psd', 'pnl'],
  'ALIANTA DE CENTRU DREAPTA PARTIDUL NATIONAL LIBERAL PARTIDUL CONSERVATOR': ['pnl', PC_FAMILY],
  'ALIANTA DE CENTRU DREAPTA PNL PC': ['pnl', PC_FAMILY],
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
  // 2012, Maramureș: PDL keyed by its PD and PLD families, as ARD is.
  'UNIUNEA PENTRU MARAMURES PDL UNPR': ['pd', 'pld', 'party:uniunea-nationala-pentru-progresul-romaniei'],
}

// Alliances whose ballot names hide their members, researched for the owner on 8 December 2026. Each membership holds
// only for the local edition its sources cover (ballot dates starting with one of `dates`); a name reused in another
// edition by a different alliance gets its own entry. Sources are in the Hartă notes (harta-notes.ts).
type ResearchedEdition = { readonly members: readonly string[]; readonly dates: readonly string[] }
const EDITION_2016 = ['2016-'] as const
const EDITION_2020 = ['2020-', '2021-'] as const
const EDITION_2024 = ['2024-'] as const
const PPU_SL = 'party:partidul-umanist-social-liberal'
const PNTCD = 'party:partidul-national-taranesc-crestin-democrat'
const in2020 = (members: readonly string[]): readonly ResearchedEdition[] => [{ members, dates: EDITION_2020 }]
const EDITION_2012 = ['2012-'] as const
const in2012 = (members: readonly string[]): readonly ResearchedEdition[] => [{ members, dates: EDITION_2012 }]
// PDL is keyed by its PD and PLD families, as ARD is, so a 2016 PNL mayor continues it after the 2014 merger.
const PDL = ['pd', 'pld'] as const
const UNPR = 'party:uniunea-nationala-pentru-progresul-romaniei'
const PER = 'party:partidul-ecologist-roman'
const FDGR = 'party:forumul-democrat-al-germanilor-din-romania'

const RESEARCHED_MEMBERS: Readonly<Record<string, readonly ResearchedEdition[]>> = {
  // The 2012 county alliances (owner, 12 December 2026: core members only). The Central Electoral Bureau's list of
  // electoral signs (Monitorul Oficial nr. 275/2012) captions each as an electoral alliance; the members come from dated
  // press. Bacău: UNPR ran its own lists in some communes, so only PDL, which holds for every place, is recorded.
  'MISCAREA CRESTIN LIBERALA': in2012([...PDL, PER]),
  'ALIANTA ELECTORALA POPULARA PROGRESISTA EUROPEANA LIBERALA': in2012([...PDL, UNPR, PNTCD]),
  'MISCAREA PENTRU NOUL MEHEDINTI': in2012([...PDL, UNPR, PNTCD, PER]),
  'MISCAREA PENTRU BOTOSANI': in2012(PDL),
  'ALIANTA PENTRU ARGES SI MUSCEL': in2012([...PDL, PNTCD]),
  'ALIANTA PENTRU TELEORMAN': in2012([...PDL, PNTCD]),
  'ALIANTA PENTRU BACAU': in2012(PDL),
  'UNIUNEA SOCIAL POPULARA': in2012([...PDL, UNPR, PNTCD]),
  'ALIANTA PENTRU IALOMITA': in2012([...PDL, UNPR]),
  'ALIANTA POPULAR CRESTINA': in2012([...PDL, UNPR, PNTCD]),
  'ALIANTA PENTRU VIITORUL BRAILEI': in2012([...PDL, UNPR, PNTCD]),
  'ALIANTA PENTRU MURES': in2012([...PDL, UNPR, PER]),
  'ALIANTA PENTRU PROGRES': in2012([...PDL, UNPR]),
  'ALIANTA PENTRU VRANCEA': in2012([...PDL, UNPR]),
  'MISCAREA PENTRU NOUL GIURGIU': in2012([...PDL, PER]),
  // Not a PDL alliance: PNȚCD with the German Democratic Forum.
  'UNIUNEA PENTRU TIMIS': in2012([PNTCD, FDGR]),
  'ALIANTA ELECTORALA COALITIA PENTRU MARAMURES CMM': in2020(['psd', PNTCD, PPU_SL]),
  'PRO CARAS SEVERIN': in2020(['psd', 'pro', 'alde']),
  'ALIANTA SOCIAL LIBERALA': in2020(['psd', 'alde']),
  'ALIANTA ELECTORALA MPP EMNP': [{ members: HUNGARIAN_CIVIC_MEMBERS, dates: EDITION_2016 }],
  'ALIANTA MAGHIARA DIN TRANSILVANIA': in2020(HUNGARIAN_CIVIC_MEMBERS),
  'ALIANTA MAGHIARA DIN TRANSILVANIA ERDELYI MAGYAR SZOVETSEG AMT EMSZ': in2020(HUNGARIAN_CIVIC_MEMBERS),
  // The merged party since 1 November 2022.
  'ALIANTA MAGHIARA DIN TRANSILVANIA ERDELYI MAGYAR SZOVETSEG': [{ members: HUNGARIAN_CIVIC_MEMBERS, dates: EDITION_2024 }],
}

// Local lists that each won one mayoralty, keyed by the locality's SIRUTA: the research names one place per list, so a
// list with the same ballot name elsewhere gets none of these members.
type OnePlaceList = { readonly name: string; readonly editions: readonly ResearchedEdition[] }
const forPlaces = (places: readonly (readonly [string, string])[], members: readonly string[]) =>
  places.map(([siruta, place]): [string, OnePlaceList] => [siruta, { name: `ALIANTA PENTRU ${place}`, editions: in2020(members) }])
// Bistrița-Năsăud 2020: BEJ nr. 6 registered each „Alianța pentru <localitate>" of PSD, ALDE and PRO România by its own
// decision of 10 August 2020.
const BISTRITA_NASAUD_2020 = [
  ['32483', 'BECLEAN'], ['32633', 'BISTRITA BARGAULUI'], ['32704', 'BUDACU DE JOS'], ['32768', 'BUDESTI'], ['32811', 'CAIANU MIC'],
  ['33122', 'CHIUZA'], ['32955', 'CICEU GIURGESTI'], ['179953', 'CICEU MIHAIESTI'], ['33177', 'COSBUC'], ['33202', 'DUMITRA'],
  ['179686', 'DUMITRITA'], ['33275', 'GALATII BISTRITEI'], ['33364', 'ILVA MICA'], ['33382', 'JOSENII BARGAULUI'], ['33435', 'LECHINTA'],
  ['33541', 'LIVEZILE'], ['33729', 'MAGURA ILVEI'], ['33621', 'MAIERU'], ['33765', 'MARISELU'], ['33881', 'MILAS'], ['33952', 'MONOR'],
  ['179659', 'NEGRILESTI'], ['33989', 'NIMIGEA'], ['34155', 'PARVA'], ['179720', 'POIANA ILVEI'], ['34235', 'PRUNDU BARGAULUI'],
  ['34262', 'REBRA'], ['34333', 'RODNA'], ['34360', 'ROMULI'], ['34397', 'SALVA'], ['34645', 'SIEU'], ['34770', 'SIEU ODORHEI'],
  ['34850', 'SIEUT'], ['34422', 'SILIVASU DE CAMPIE'], ['34477', 'SINMIHAIU DE CAMPIE'], ['34903', 'SINTEREAG'], ['35152', 'TARLISUA'],
  ['34985', 'TEACA'], ['35054', 'TELCIU'], ['35090', 'TIHA BARGAULUI'], ['35269', 'URIU'], ['35429', 'ZAGRA'],
] as const
// Prahova 2020: PSD and PPU-SL (Newsweek, 11 September 2020; no BEJ decision was found online).
const PRAHOVA_2020 = [
  ['130981', 'BAICOI'], ['131069', 'BOLDESTI SCAENI'], ['132510', 'CEPTURA'], ['133278', 'FANTANELE'], ['134050', 'MAGURENI'],
  ['134443', 'PODENII NOI'], ['135020', 'RAFOV'], ['135618', 'STEFESTI'], ['135654', 'TALEA'], ['131817', 'VALENII DE MUNTE'],
] as const
const ONE_PLACE_MEMBERS: ReadonlyMap<string, OnePlaceList> = new Map([
  ...forPlaces(BISTRITA_NASAUD_2020, ['psd', 'alde', 'pro']),
  ...forPlaces(PRAHOVA_2020, ['psd', PPU_SL]),
  // Neamț 2020: the BEJ nr. 29 list of registered alliances (13 August 2020).
  ['120968', { name: 'ALIANTA ELECTORALA ALIANTA PENTRU BICAZ 2020', editions: in2020(['psd', PPU_SL]) }],
  ['121055', { name: 'ALIANTA ELECTORALA ALIANTA PENTRU TARGU NEAMT 2020', editions: in2020(['psd', PPU_SL]) }],
  // Press reports. "P.r." in Balș is PRO România by context (the owner accepted the reading).
  ['135315', { name: 'ALIANTA PRO STARCHIOJD', editions: in2020(['psd', 'pro']) }],
  ['125418', { name: 'ALIANTA ELECTORALA PSD P R BALS', editions: in2020(['psd', 'pro']) }],
  ['179178', { name: 'ALIANTA ELECTORALA PSD PPU SOCIAL LIBERAL', editions: in2020(['psd', PPU_SL]) }],
  ['61372', { name: 'PSD PNTCD', editions: in2020(['psd', PNTCD]) }],
  // The ballot misspells „Alianța".
  ['20297', { name: 'ALINTA PARTIDUL NATIONAL LIBERAL UNIUNEA SALVATI ROMANIA PARTIDUL LIBERTATE UNITATE SI SOLIDARITATE PNL USR PLUS', editions: in2020(['pnl', ...USR_PLUS_MEMBERS]) }],
  // PRO România with Partidul București 2020, and PSD with "Partidul Republican" (Cenei, Șag): the second party's identity is
  // not established, so only the established members are recorded.
  ['179169', { name: 'ALIANTA PRO BUCURESTI 2020', editions: in2020(['pro']) }],
  ['156277', { name: 'ALIANTA PENTRU CENEI', editions: in2020(['psd']) }],
  // Șag: PSD, ALDE and Partidul Republican in 2020 (press); PSD and PUSL in 2024 (BEJ nr. 37 Timiș, Decizia 65/19.04.2024).
  ['158779', { name: 'ALIANTA PENTRU SAG', editions: [{ members: ['psd', 'alde'], dates: EDITION_2020 }, { members: ['psd', PPU_SL], dates: EDITION_2024 }] }],
])

/** Whether a locality has researched one-place list members, so its winner must be resolved with its SIRUTA. */
export function hasOnePlaceMembers(siruta: string): boolean {
  return ONE_PLACE_MEMBERS.has(siruta)
}

const editionMembers = (editions: readonly ResearchedEdition[], ballotDate: string) =>
  editions.find(({ dates }) => dates.some((prefix) => ballotDate.startsWith(prefix)))?.members ?? []

function listMembers(name: string, ballotDate: string, siruta?: string): readonly string[] {
  const local = siruta === undefined ? undefined : ONE_PLACE_MEMBERS.get(siruta)
  if (local?.name === name) return editionMembers(local.editions, ballotDate)
  const researched = RESEARCHED_MEMBERS[name]
  if (researched) return editionMembers(researched, ballotDate)
  return MEMBERS_BY_NAME[name] ?? []
}

// PDL and PNL approved their merger at the joint congress on 26 July 2014.
const PDL_PNL_MERGER_DATE = '2014-07-26'

export function localPartyFamilies(line: Line, name: string, ballotDate: string, siruta?: string): readonly string[] {
  const chart = CHART_FAMILIES.get(line)
  // PNL stood separately from PD before the merger. In Partide, CDR represented PNL in 1996 only.
  const historical = line === 'pnl' ? ['pnl'] : line === 'cdr' && !ballotDate.startsWith('1996-') ? ['cdr'] : chart
  const members = line === 'other' ? listMembers(name, ballotDate, siruta) : [...(historical?.length ? historical : [line]), ...(OTHER_MEMBERS[line] ?? [])]
  // PDL brought both PD and PLD into PNL in 2014, including when PNL later stood in an alliance.
  const families = ballotDate >= PDL_PNL_MERGER_DATE && members.includes('pnl') ? [...members, 'pd', 'pld'] : members
  return carriesConservativeFamily(families, ballotDate) ? [...families, PC_FAMILY] : families
}
