import type { StudyFigureDefinition } from '../../../registry/study-figure-types'
import { localized } from '../../../registry/study-types'
import { formatStudyPercent } from '../../../lib/study-format'
import { METRO_COVERAGE_ROWS } from './metro-coverage-data'
import { MetroCoverageStatic } from './metro-coverage-static'

/** The study's figures, by the id its chapters name in `<Figure id="…" />`. */
export const FIGURES: readonly StudyFigureDefinition[] = [
  {
    id: 'acoperire-metropolitana',
    title: { ro: 'Ce parte din România cuprind cele 100 de municipii și împrejurimile lor' },
    caption: {
      ro: 'Patru măsuri, fiecare cu perioada ei de referință: nu sunt o serie în timp. Salariații sunt numărați unde îi raportează angajatorul, nu unde locuiesc.',
    },
    // Every value the figure draws or prints: each row's total, its municipalities and their surroundings.
    claimIds: METRO_COVERAGE_ROWS.flatMap((row) => [row.claimId, `${row.claimId}.cores`, `${row.claimId}.surroundings`]),
    sourceIds: ['LAW', 'R21', 'POP107D', 'FOM104D', 'LOC101B'],
    boxClassName: 'min-h-72',
    Static: MetroCoverageStatic,
    loadInteractive: () => import('./metro-coverage-interactive').then((module) => ({ default: module.MetroCoverageInteractive })),
    table: {
      caption: { ro: 'Ponderea în totalul României, pe măsuri' },
      columns: [{ ro: 'Măsura' }, { ro: 'Perioada' }, { ro: 'Cele 100 de municipii' }, { ro: 'Localitățile listate în jurul lor' }, { ro: 'Municipii și împrejurimi' }],
      rows: (locale) =>
        METRO_COVERAGE_ROWS.map((row) => [
          localized(row.measure, locale),
          localized(row.reference, locale),
          formatStudyPercent(row.cores, locale),
          formatStudyPercent(row.surroundings, locale),
          formatStudyPercent(row.total, locale),
        ]),
    },
  },
]
