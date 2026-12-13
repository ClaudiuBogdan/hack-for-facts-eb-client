import type { Line } from './lines'

/**
 * Political families across renames and alliances (owner, 30 November 2026): each list stays its own line, as on the
 * ballot, and a striped join in the two forms' colours ties a family's form at one election to its form at the next.
 * An alliance carries every member family (owner's choice): DA is the PNL's and the PD's form in 2004, USL the PSD's
 * and the PNL's in 2012. Transparenta.eu's reading of the parties' history, said in the notes:
 * - PSD: FDSN (1992), renamed PDSR (1993); Polul Democrat-Social led by PDSR (2000); PSD, formed by PDSR and PSDR,
 *   with PUR (2004), with PC (2008), in USL (2012), alone from 2016; with UNPR and PC (European 2014); with PNL
 *   (European 2024).
 * - PNL: alone (1992), in CDR (1996), alone (2000), in DA with PD (2004), alone (2008), in USL (2012), alone from 2016 (PDL joined
 *   it in 2014); with PSD (European 2024).
 * - PD: FSN (1992), renamed PD (1993); in USD with PSDR (1996); alone (2000); in DA (2004); PDL, PD with PLD (2008);
 *   leading ARD (2012); into PNL (2014).
 * - CDR: CDR (1992, 1996), CDR 2000.
 * - PLD (European 2007) into PDL (European 2009).
 */

export type Family = 'psd' | 'pnl' | 'pd' | 'cdr' | 'pld'

/** Each family's form by election year, at the Chamber and the Senate (the same lists stood for both). */
const PARLIAMENT: Readonly<Record<Family, Readonly<Record<string, Line>>>> = {
  psd: { '1992': 'fdsn', '1996': 'pdsr', '2000': 'pdsr2000', '2004': 'psdpur', '2008': 'psdpc', '2012': 'usl', '2016': 'psd', '2020': 'psd', '2024': 'psd' },
  pnl: { '1992': 'pnl', '1996': 'cdr', '2000': 'pnl', '2004': 'da', '2008': 'pnl', '2012': 'usl', '2016': 'pnl', '2020': 'pnl', '2024': 'pnl' },
  pd: { '1992': 'fsn', '1996': 'usd', '2000': 'pd', '2004': 'da', '2008': 'pdl', '2012': 'ard', '2016': 'pnl' },
  cdr: { '1992': 'cdr', '1996': 'cdr', '2000': 'cdr2000' },
  pld: {},
}

/** Each family's form by election year, at the European Parliament. */
const EUROPEAN: Readonly<Record<Family, Readonly<Record<string, Line>>>> = {
  psd: { '2007': 'psd', '2009': 'psdpc', '2014': 'psdunprpc', '2019': 'psd', '2024': 'psdpnl' },
  pnl: { '2007': 'pnl', '2009': 'pnl', '2014': 'pnl', '2019': 'pnl', '2024': 'psdpnl' },
  pd: { '2007': 'pd', '2009': 'pdl', '2014': 'pdl', '2019': 'pnl' },
  cdr: {},
  pld: { '2007': 'pld', '2009': 'pdl' },
}

export type FamilyOffice = 'parliament' | 'european'

export const FAMILIES: readonly Family[] = ['psd', 'pnl', 'pd', 'cdr', 'pld']

/** The family's form at an election, if it had one there. */
export const familyForm = (office: FamilyOffice, family: Family, year: string): Line | undefined => (office === 'parliament' ? PARLIAMENT : EUROPEAN)[family][year]

// PUR became PC in 2005. PC ran in USL through ACD (PNL + PC), then merged into ALDE in 2015.
// A local list inherits the lineage even when ALDE or PUR is only one of its members.
export const PC_FAMILY = 'party:partidul-conservator'

export function carriesConservativeFamily(members: readonly string[], ballotDate: string): boolean {
  return members.includes('pur') || (ballotDate >= '2015-06-19' && members.includes('alde'))
}

/** Families documented for this ballot line across the two series. A merger's date matters when comparing local ballots. */
export function familiesOfForm(line: Line): readonly Family[] {
  return FAMILIES.filter((family) => Object.values(PARLIAMENT[family]).includes(line) || Object.values(EUROPEAN[family]).includes(line))
}

/** A join between two consecutive elections: a family's form changed from one line to another. */
export type FamilyJoin = { readonly family: Family; readonly from: { readonly year: string; readonly line: Line }; readonly to: { readonly year: string; readonly line: Line } }

/**
 * The joins a series draws: for each family, each pair of consecutive elections where its form changed. A pair where
 * the form stayed the same is the line's own solid segment; a pair with a form missing on either side gets no join.
 */
export function familyJoinsOf(office: FamilyOffice, years: readonly string[]): readonly FamilyJoin[] {
  return FAMILIES.flatMap((family) =>
    years.slice(1).flatMap((year, index) => {
      const before = years[index] ?? ''
      const from = familyForm(office, family, before)
      const to = familyForm(office, family, year)
      return from && to && from !== to ? [{ family, from: { year: before, line: from }, to: { year, line: to } }] : []
    }),
  )
}
