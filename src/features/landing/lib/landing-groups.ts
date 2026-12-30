import {
  Activity,
  BarChart2,
  BookOpen,
  Boxes,
  Briefcase,
  Building2,
  FileStack,
  Gavel,
  HeartHandshake,
  Landmark,
  ListOrdered,
  Map,
  Scale,
  Users,
  Vote,
  Wrench,
} from 'lucide-react'
import type { LinkProps } from '@tanstack/react-router'
import { msg } from '@lingui/core/macro'
import type { MessageDescriptor } from '@lingui/core'
import { isFeatureEnabled } from '@/config/feature-flags'
import { STUDY_INDEX } from '@/features/studies/registry/study-index'

/**
 * The surfaces the landing page can offer, and the gates that decide whether it
 * may.
 *
 * Titles and blurbs are `msg` descriptors rather than translated strings: this
 * module is evaluated once per process, and on the server that process answers
 * every locale. A `t` call here would bake the first request's language into
 * every later one; the descriptor is resolved at render with `i18n._`.
 *
 * `to` is typed against the generated route tree — a path that stops existing
 * fails `yarn run check` rather than 404-ing in someone's browser.
 *
 * A gate is the area's feature flag (`src/config/feature-flags.ts`); the studies' is a published study in their registry.
 * Parliament had one on mock mode, carried over from the prototype; its pages
 * have read the live API since August, so it was taken off (owner, 23 November).
 * Hiding, not badging: the sidebar's precedent, and a homepage that advertises
 * a surface the reader cannot use costs more trust than an absent tile.
 */
export type LandingEntry = {
  readonly title: MessageDescriptor
  /** What this surface answers — the thing the sidebar's bare label cannot say. */
  readonly blurb: MessageDescriptor
  readonly to: Extract<(typeof SECTIONS)[number]['entries'][number]['to'], LinkProps['to']>
  readonly icon: typeof Landmark
  /** Omitted = always shown. */
  readonly gate?: () => boolean
}

export type LandingGroup = {
  readonly key: string
  readonly title: MessageDescriptor
  readonly entries: readonly LandingEntry[]
}

const SECTIONS = [
  {
    key: 'bani',
    title: msg`Banii publici`,
    entries: [
      {
        title: msg`Buget național`,
        blurb: msg`De unde vin banii statului și pe ce se duc, an de an.`,
        to: '/national-budget',
        icon: Boxes,
      },
      {
        title: msg`Achiziții publice`,
        blurb: msg`Ce cumpără statul și de la cine: contracte și achiziții directe din SEAP.`,
        to: '/procurement',
        icon: Landmark,
      },
      {
        title: msg`Investiții publice`,
        blurb: msg`Obiective de investiții, etape și plăți, pe județ și localitate.`,
        // Keep this gated route in Romanian until an English version is available.
        to: '/investitii-publice',
        icon: Wrench,
        gate: () => isFeatureEnabled('publicInvestments'),
      },
      {
        title: msg`PNRR`,
        blurb: msg`Proiectele finanțate prin PNRR: cine primește banii și pentru ce.`,
        to: '/pnrr',
        icon: FileStack,
      },
    ],
  },
  {
    key: 'institutii',
    title: msg`Instituții și organizații`,
    entries: [
      {
        title: msg`Instituții publice`,
        blurb: msg`Primării, ministere, școli și spitale, comparate după venituri și cheltuieli.`,
        to: '/public-institutions',
        icon: ListOrdered,
      },
      {
        title: msg`Firme`,
        blurb: msg`Orice firmă din România: bilanțuri, angajați și contracte cu statul.`,
        to: '/companies',
        icon: Briefcase,
      },
      {
        title: msg`Întreprinderi publice`,
        blurb: msg`Firmele statului și ale primăriilor: cine le controlează și cum le merge.`,
        to: '/public-enterprises',
        icon: Building2,
      },
      {
        title: msg`ONG-uri`,
        blurb: msg`Asociații și fundații, cu banii lor și serviciile sociale licențiate.`,
        to: '/ngos',
        icon: HeartHandshake,
      },
    ],
  },
  {
    key: 'lege',
    // Parliament and elections sit here rather than in a group of their own:
    // a group of their own would be two links under a heading.
    title: msg`Lege, justiție și alegeri`,
    entries: [
      {
        title: msg`Legislație`,
        blurb: msg`Legi, ordonanțe și hotărâri din Monitorul Oficial, cu modificările lor.`,
        to: '/legislation',
        icon: Scale,
      },
      {
        title: msg`Justiție`,
        blurb: msg`Ce se judecă în instanțe, pe materii și județe.`,
        to: '/justice',
        icon: Gavel,
      },
      {
        title: msg`Parlament`,
        blurb: msg`Membri, grupuri, voturi și traseul legislativ al inițiativelor.`,
        to: '/parlament',
        icon: Users,
      },
      {
        title: msg`Alegeri`,
        blurb: msg`Rezultatele alegerilor, pe partide: voturi și prezență la fiecare scrutin.`,
        to: '/alegeri',
        icon: Vote,
        gate: () => isFeatureEnabled('elections'),
      },
    ],
  },
  {
    key: 'instrumente',
    title: msg`Statistici și instrumente`,
    entries: [
      {
        title: msg`Hartă`,
        blurb: msg`Cheltuielile fiecărei primării și ale fiecărui județ, pe hartă.`,
        to: '/map',
        icon: Map,
      },
      {
        title: msg`Grafice`,
        blurb: msg`Construiește și salvează propriile grafice din datele platformei.`,
        to: '/charts',
        icon: BarChart2,
      },
      {
        title: msg`Statistici INS`,
        blurb: msg`Salarii, prețuri, șomaj și populație, pentru țară, județe și localități.`,
        to: '/ins',
        icon: Activity,
      },
      {
        title: msg`Studii`,
        blurb: msg`Analize pe date publice verificate, cu sursa și metoda fiecărei cifre.`,
        to: '/studii',
        icon: BookOpen,
        gate: () => STUDY_INDEX.some(({ status }) => status === 'published'),
      },
    ],
  },
] as const

export const LANDING_GROUPS: readonly LandingGroup[] = SECTIONS

/** Applies each entry's gate and drops groups left empty. */
export function visibleGroups(): readonly LandingGroup[] {
  return LANDING_GROUPS.map((group) => ({
    ...group,
    entries: group.entries.filter((entry) => entry.gate?.() ?? true),
  })).filter((group) => group.entries.length > 0)
}
