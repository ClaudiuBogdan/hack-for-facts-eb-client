import { t } from '@lingui/core/macro'
import type { ElectionAllocationPhase } from '@/schemas/elections-catalog'
import type { ElectionResultTally } from '@/schemas/elections-results'

/**
 * Party lines (owner, 2026-11-28 and 2026-11-29; `docs/design/elections/pages.md`, Partide lines and Older lists): a
 * party by its actor key; a list (lists carry no actor key) by its ballot label once normalised. A list with a party's
 * own name joins that party; an alliance or a renamed party is a line of its own, as on the ballot („Alianța USR PLUS"
 * 2020 and „Alianța 2020 USR PLUS" 2019 on USR, „Alianța AUR" 2024 on AUR); a list under 3% in every election stays in
 * „Alte partide"; the independents are one line by kind with the label dropped. Transparenta.eu's grouping, said in
 * the page's notes.
 */

const FAMILIES = {
  psd: ['partidul-social-democrat'],
  pnl: ['partidul-national-liberal'],
  pdl: ['partidul-democrat-liberal'],
  usr: ['uniunea-salvati-romania', 'alianta-usr-plus'],
  udmr: ['uniunea-democrata-maghiara-din-romania'],
  aur: ['alianta-pentru-unirea-romanilor'],
  pmp: ['partidul-miscarea-populara'],
  alde: ['partidul-alianta-liberalilor-si-democratilor', 'partidul-alianta-liberalilor-si-democratilor-alde'],
  pro: ['partidul-pro-romania'],
  prm: ['partidul-romania-mare'],
  adu: ['alianta-dreapta-unita-usr-pmp-forta-dreptei'],
  psdpnl: ['alianta-electorala-psd-pnl'],
  sos: ['partidul-s-o-s-romania'],
  pot: ['partidul-oamenilor-tineri'],
  // Lines of the older elections (1992–2019), linked by ballot name below; four carry an actor key in the European data.
  fdsn: [],
  fsn: [],
  cdr: [],
  cdr2000: [],
  punr: [],
  psm: [],
  pdar: [],
  pdsr: [],
  pdsr2000: [],
  usd: [],
  pd: ['partidul-democrat'],
  apr: [],
  psdpur: [],
  da: [],
  psdpc: ['alianta-politica-partidul-social-democrat-partidul-conservator'],
  pngcd: ['partidul-noua-generatie-crestin-democrat'],
  pld: ['partidul-liberal-democrat'],
  usl: [],
  ard: [],
  ppdd: ['partidul-poporului-dan-diaconescu'],
  psdunprpc: [],
  reper: ['partidul-reinnoim-proiectul-european-al-romaniei'],
  // The county councils' older lists (2004–2020), by ballot name: PUR had 6.4% of the county councils' votes in 2004.
  pur: [],
} as const

export type Line = keyof typeof FAMILIES | 'ind' | 'other'

const LINE_OF_ACTOR = new Map<string, Line>(Object.entries(FAMILIES).flatMap(([line, keys]) => (keys as readonly string[]).map((key) => [key, line as Line] as const)))

/** The lists drawn on a line, by their normalised ballot label: the two alliances, and two lists on their party's line. */
const LIST_LINES: Readonly<Record<string, Line>> = {
  'ALIANTA DREAPTA UNITA USR PMP FORTA DREPTEI': 'adu',
  'ALIANTA ELECTORALA PSD PNL': 'psdpnl',
  'ALIANTA USR PLUS': 'usr',
  'ALIANTA AUR': 'aur',
  // The older elections' lists, by ballot name: a party's own name joins it; alliances and renamed parties stay apart.
  'ALIANTA 2020 USR PLUS': 'usr',
  'PARTIDUL SOCIAL DEMOCRAT': 'psd',
  'PARTIDUL NATIONAL LIBERAL': 'pnl',
  'PARTIDUL DEMOCRAT LIBERAL': 'pdl',
  'UNIUNEA SALVATI ROMANIA': 'usr',
  'UNIUNEA DEMOCRATA MAGHIARA DIN ROMANIA': 'udmr',
  'PARTIDUL ROMANIA MARE': 'prm',
  'PARTIDUL MISCAREA POPULARA': 'pmp',
  'PARTIDUL ALIANTA LIBERALILOR SI DEMOCRATILOR': 'alde',
  'FRONTUL DEMOCRAT AL SALVARII NATIONALE': 'fdsn',
  'FRONTUL SALVARII NATIONALE': 'fsn',
  'CONVENTIA DEMOCRATICA DIN ROMANIA': 'cdr',
  'CONVENTIA DEMOCRATA ROMANA': 'cdr',
  'CONVENTIA DEMOCRATA ROMANA 2000': 'cdr2000',
  'PARTIDUL UNITATII NATIONALE ROMANE': 'punr',
  'PARTIDUL SOCIALIST AL MUNCII': 'psm',
  'PARTIDUL DEMOCRAT AGRAR DIN ROMANIA': 'pdar',
  'PARTIDUL DEMOCRATIEI SOCIALE DIN ROMANIA': 'pdsr',
  'POLUL DEMOCRAT SOCIAL DIN ROMANIA P D S R': 'pdsr2000',
  'UNIUNEA SOCIAL DEMOCRATA': 'usd',
  'PARTIDUL DEMOCRAT': 'pd',
  'ALIANTA PENTRU ROMANIA': 'apr',
  'UNIUNEA NATIONALA PSD PUR': 'psdpur',
  'ALIANTA DREPTATE SI ADEVAR PNL PD': 'da',
  'ALIANTA POLITICA PARTIDUL SOCIAL DEMOCRAT PARTIDUL CONSERVATOR': 'psdpc',
  'ALIANTA ELECTORALA PSD PC': 'psdpc',
  'PARTIDUL NOUA GENERATIE CRESTIN DEMOCRAT': 'pngcd',
  'UNIUNEA SOCIAL LIBERALA': 'usl',
  // The only county-named USL list: Cluj's, in 2012's mayor races (probe of every county, 1 December 2026).
  'UNIUNEA SOCIAL LIBERALA CLUJ PSD PNL': 'usl',
  'ALIANTA ROMANIA DREAPTA': 'ard',
  'PARTIDUL POPORULUI DAN DIACONESCU': 'ppdd',
  'ALIANTA ELECTORALA PSD UNPR PC': 'psdunprpc',
  // The county councils' lists carry no party key before 2024 (owner, 30 November 2026: Hartă's older years).
  'PARTIDUL PRO ROMANIA': 'pro',
  'ALIANTA PENTRU UNIREA ROMANILOR': 'aur',
  'PARTIDUL ALIANTA LIBERALILOR SI DEMOCRATILOR ALDE': 'alde',
  'PARTIDUL UMANIST DIN ROMANIA SOCIAL LIBERAL': 'pur',
}

/** The lists above that a party joined under another name: on a party's line in the analytics, under their own on a ballot. */
const JOINED_LISTS: ReadonlySet<string> = new Set(['ALIANTA USR PLUS', 'ALIANTA 2020 USR PLUS', 'ALIANTA AUR', 'UNIUNEA SOCIAL LIBERALA CLUJ PSD PNL'])
export const isJoinedList = (label: string): boolean => JOINED_LISTS.has(normaliseLabel(label))

export function normaliseLabel(label: string): string {
  return label
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, ' ')
    .trim()
}

/** The line a competitor is drawn on. An independent's label and key (a person's name) never leave this function. */
export function lineOfCompetitor(competitor: ElectionResultTally['competitor']): Line {
  if (competitor.kind === 'independent' || competitor.kind === 'independents_bucket') return 'ind'
  if (competitor.actorKey) return LINE_OF_ACTOR.get(competitor.actorKey) ?? 'other'
  if (competitor.kind === 'list') return LIST_LINES[normaliseLabel(competitor.label)] ?? 'other'
  return 'other'
}

export type LineCount = { readonly line: Line; readonly value: number; readonly suspect: boolean; readonly share?: number; readonly denominator?: string }

/** Lines by size, then the independents, then „Alte partide"; printed zeros kept. */
export function ordered(rows: readonly LineCount[]): readonly LineCount[] {
  const rank = (line: Line) => (line === 'other' ? 2 : line === 'ind' ? 1 : 0)
  return [...rows].sort((a, b) => rank(a.line) - rank(b.line) || b.value - a.value)
}

/** One vote row uses the published percentage. Grouped rows can use a denominator only if it qualifies for every member. */
export function publishedShare(rows: readonly Pick<ElectionResultTally, 'share' | 'value'>[]): number | undefined {
  const first = rows[0]?.share
  if (!first) return undefined
  if (rows.length === 1) return Number(first.percent) / 100
  if (!rows.every((row) => row.share?.denominator === first.denominator) || Number(first.denominator) <= 0) return undefined
  return rows.reduce((sum, row) => sum + Number(row.value), 0) / Number(first.denominator)
}

export type ShareBasis = 'published' | 'reported'

/** Within one election the denominators must agree. Different elections have different electorates. */
export function comparisonBasis(scopes: readonly (readonly LineCount[])[]): ShareBasis {
  for (const rows of scopes) {
    if (rows.some((row) => row.share === undefined || row.denominator !== rows[0]?.denominator)) return 'reported'
  }
  return 'published'
}

export function voteShare(votes: number | null | undefined, published: number | null | undefined, reportedVotes: number | null, basis?: ShareBasis) {
  if (votes == null) return null
  if (published != null && basis !== 'reported') return { value: published, basis: 'published' as const }
  return reportedVotes !== null && reportedVotes > 0 ? { value: votes / reportedVotes, basis: 'reported' as const } : null
}

export function rowShare(row: LineCount | undefined, reportedVotes: number, basis?: ShareBasis) {
  return voteShare(row?.value, row?.share, reportedVotes, basis)
}

export const shareLabel = (value: string, basis: ShareBasis) => basis === 'reported' ? t`${value} din voturile raportate` : value

/**
 * One measure and one allocation phase folded into lines: the counts summed,
 * a SUSPECT member marking its line. `null` when the place has no such rows:
 * missing, never zero. Phases are never summed with each other.
 */
export function foldLines(tallies: readonly ElectionResultTally[], measure: string, phase: ElectionAllocationPhase): readonly LineCount[] | null {
  const rows = tallies.filter((tally) => tally.measure === measure && tally.allocationPhase === phase)
  if (rows.length === 0) return null
  const lines = new Map<Line, ElectionResultTally[]>()
  for (const tally of rows) {
    const line = lineOfCompetitor(tally.competitor)
    const group = lines.get(line)
    if (group) group.push(tally)
    else lines.set(line, [tally])
  }
  return ordered([...lines].map(([line, group]) => {
    const share = measure === 'votes' ? publishedShare(group) : undefined
    return { line, value: group.reduce((sum, row) => sum + Number(row.value), 0), suspect: group.some((row) => row.status === 'SUSPECT'), ...(share === undefined ? {} : { share, denominator: group[0]?.share?.denominator }) }
  }))
}

export const total = (rows: readonly LineCount[] | null): number => (rows ?? []).reduce((sum, row) => sum + row.value, 0)

/** The line with the most, among named lines: `null` without figures, `'tie'` when two share the most. */
export function leaderOf(rows: readonly LineCount[] | null): LineCount | 'tie' | 'undetermined' | null {
  const named = (rows ?? []).filter((row) => row.line !== 'other' && row.line !== 'ind')
  const top = named.reduce<LineCount | null>((best, row) => (best === null || row.value > best.value ? row : best), null)
  // Each folded line bounds the largest individual competitor it could hide.
  const bound = Math.max(0, ...(rows ?? []).filter((row) => row.line === 'other' || row.line === 'ind').map((row) => row.value))
  if (bound > (top?.value ?? 0)) return 'undetermined'
  if (!top || top.value === 0) return null
  if (named.filter((row) => row.value === top.value).length > 1) return 'tie'
  return bound === top.value ? 'undetermined' : top
}

export const isKnownLeader = (leader: ReturnType<typeof leaderOf>): leader is LineCount => leader !== null && typeof leader === 'object'

export interface LineStyle {
  readonly label: string
  readonly fill: string
  readonly swatch: string
  readonly stroke: string
}

export const voteShareNote = () => t`Ponderile folosesc procentele publicate sau totalul voturilor valabile pentru același electorat. Dacă această bază lipsește, ponderea se raportează la suma voturilor raportate.`

/** The parties' short names, as they are known: not translated. */
const SHORT_NAMES: Readonly<Record<Exclude<Line, 'ind' | 'other'>, string>> = {
  psd: 'PSD',
  pnl: 'PNL',
  pdl: 'PDL',
  usr: 'USR',
  udmr: 'UDMR',
  aur: 'AUR',
  pmp: 'PMP',
  alde: 'ALDE',
  pro: 'PRO România',
  prm: 'PRM',
  adu: 'ADU',
  psdpnl: 'PSD + PNL',
  sos: 'SOS România',
  pot: 'POT',
  fdsn: 'FDSN',
  fsn: 'FSN',
  cdr: 'CDR',
  cdr2000: 'CDR 2000',
  punr: 'PUNR',
  psm: 'PSM',
  pdar: 'PDAR',
  pdsr: 'PDSR',
  pdsr2000: 'Polul PDSR',
  usd: 'USD',
  pd: 'PD',
  apr: 'ApR',
  psdpur: 'PSD+PUR',
  da: 'DA PNL-PD',
  psdpc: 'PSD+PC',
  pngcd: 'PNG-CD',
  pld: 'PLD',
  usl: 'USL',
  ard: 'ARD',
  ppdd: 'PP-DD',
  psdunprpc: 'PSD-UNPR-PC',
  reper: 'REPER',
  pur: 'PUR',
}

/**
 * Colours near each party's own (Transparenta.eu's choice, always beside the
 * name). Written out in full so Tailwind sees every class.
 */
const CLASSES: Readonly<Record<Line, readonly [string, string, string]>> = {
  psd: ['fill-[#d7262e]', 'bg-[#d7262e]', 'stroke-[#d7262e]'],
  pnl: ['fill-[#f2c11b]', 'bg-[#f2c11b]', 'stroke-[#f2c11b]'],
  pdl: ['fill-[#e8751a]', 'bg-[#e8751a]', 'stroke-[#e8751a]'],
  usr: ['fill-[#1e64c8]', 'bg-[#1e64c8]', 'stroke-[#1e64c8]'],
  udmr: ['fill-[#2f8f46]', 'bg-[#2f8f46]', 'stroke-[#2f8f46]'],
  aur: ['fill-[#8c6a1c]', 'bg-[#8c6a1c]', 'stroke-[#8c6a1c]'],
  pmp: ['fill-[#7fc3e8]', 'bg-[#7fc3e8]', 'stroke-[#7fc3e8]'],
  alde: ['fill-[#4b5fa8]', 'bg-[#4b5fa8]', 'stroke-[#4b5fa8]'],
  pro: ['fill-[#7b3fa0]', 'bg-[#7b3fa0]', 'stroke-[#7b3fa0]'],
  prm: ['fill-[#3a3a5c]', 'bg-[#3a3a5c]', 'stroke-[#3a3a5c]'],
  adu: ['fill-[#5b9be6]', 'bg-[#5b9be6]', 'stroke-[#5b9be6]'],
  psdpnl: ['fill-[#ec8a2f]', 'bg-[#ec8a2f]', 'stroke-[#ec8a2f]'],
  sos: ['fill-[#9b1c4a]', 'bg-[#9b1c4a]', 'stroke-[#9b1c4a]'],
  pot: ['fill-[#1f9e8f]', 'bg-[#1f9e8f]', 'stroke-[#1f9e8f]'],
  fdsn: ['fill-[#b03a48]', 'bg-[#b03a48]', 'stroke-[#b03a48]'],
  fsn: ['fill-[#8e5a9b]', 'bg-[#8e5a9b]', 'stroke-[#8e5a9b]'],
  cdr: ['fill-[#2b6cb0]', 'bg-[#2b6cb0]', 'stroke-[#2b6cb0]'],
  cdr2000: ['fill-[#6b9bd2]', 'bg-[#6b9bd2]', 'stroke-[#6b9bd2]'],
  punr: ['fill-[#5d4037]', 'bg-[#5d4037]', 'stroke-[#5d4037]'],
  psm: ['fill-[#7f1d1d]', 'bg-[#7f1d1d]', 'stroke-[#7f1d1d]'],
  pdar: ['fill-[#9e9d24]', 'bg-[#9e9d24]', 'stroke-[#9e9d24]'],
  pdsr: ['fill-[#c62828]', 'bg-[#c62828]', 'stroke-[#c62828]'],
  pdsr2000: ['fill-[#e57373]', 'bg-[#e57373]', 'stroke-[#e57373]'],
  usd: ['fill-[#f57c00]', 'bg-[#f57c00]', 'stroke-[#f57c00]'],
  pd: ['fill-[#ff9e40]', 'bg-[#ff9e40]', 'stroke-[#ff9e40]'],
  apr: ['fill-[#00838f]', 'bg-[#00838f]', 'stroke-[#00838f]'],
  psdpur: ['fill-[#ad1457]', 'bg-[#ad1457]', 'stroke-[#ad1457]'],
  da: ['fill-[#f9a825]', 'bg-[#f9a825]', 'stroke-[#f9a825]'],
  psdpc: ['fill-[#c2185b]', 'bg-[#c2185b]', 'stroke-[#c2185b]'],
  pngcd: ['fill-[#6d4c41]', 'bg-[#6d4c41]', 'stroke-[#6d4c41]'],
  pld: ['fill-[#0277bd]', 'bg-[#0277bd]', 'stroke-[#0277bd]'],
  usl: ['fill-[#d84315]', 'bg-[#d84315]', 'stroke-[#d84315]'],
  ard: ['fill-[#1565c0]', 'bg-[#1565c0]', 'stroke-[#1565c0]'],
  ppdd: ['fill-[#558b2f]', 'bg-[#558b2f]', 'stroke-[#558b2f]'],
  psdunprpc: ['fill-[#b71c1c]', 'bg-[#b71c1c]', 'stroke-[#b71c1c]'],
  reper: ['fill-[#5c6bc0]', 'bg-[#5c6bc0]', 'stroke-[#5c6bc0]'],
  pur: ['fill-[#8e24aa]', 'bg-[#8e24aa]', 'stroke-[#8e24aa]'],
  ind: ['fill-[#57534e]', 'bg-[#57534e]', 'stroke-[#57534e]'],
  other: ['fill-[#a8a29e]', 'bg-[#a8a29e]', 'stroke-[#a8a29e]'],
}

/** Party rows on record pages carry the printed label without a competitor identifier. */
const LINE_BY_PARTY_LABEL = new Map<string, Line>([
  // Only the party's own name. An alliance grouped with it in analytics keeps its printed label on a ballot.
  ...Object.entries(FAMILIES).flatMap(([line, keys]) => keys[0] ? [[normaliseLabel(keys[0]), line as Line] as const] : []),
  ...Object.entries(SHORT_NAMES).map(([line, label]) => [normaliseLabel(label), line as Line] as const),
])

export const printedPartyLine = (label: string): Line => LINE_BY_PARTY_LABEL.get(normaliseLabel(label)) ?? 'other'

export function lineLabel(line: Line): string {
  if (line === 'ind') return t`Independenți`
  if (line === 'other') return t`Alte partide`
  return SHORT_NAMES[line]
}

export function lineStyle(line: Line): LineStyle {
  const [fill, swatch, stroke] = CLASSES[line]
  return { label: lineLabel(line), fill, swatch, stroke }
}

/** Text that reads on the line's swatch. */
export const onSwatch = (line: Line) => (line === 'pnl' || line === 'pmp' || line === 'da' || line === 'pd' || line === 'pdar' || line === 'cdr2000' || line === 'pdsr2000' ? 'text-foreground' : 'text-white')

/** Every named line: the parties and alliances a reader can pick on the map. */
export const NAMED_LINES = Object.keys(FAMILIES) as readonly Exclude<Line, 'ind' | 'other'>[]
