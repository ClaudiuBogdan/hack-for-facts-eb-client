import type { GqlReportType } from '@/schemas/reporting'
import type { ChallengeLocale } from '../../types'

/** Whom the notes above the figures speak of. A secondary creditor's totals hold its own money and that of the institutions financed through it. */
export type ExplainerSubject = 'city-hall' | 'entity' | 'secondary-creditor'

export type ChallengeEntityAnalysisExplainerProps = {
  readonly locale: ChallengeLocale
  readonly reportType: Extract<
    GqlReportType,
    'PRINCIPAL_AGGREGATED' | 'SECONDARY_AGGREGATED' | 'DETAILED'
  >
  readonly inflationAdjusted: boolean
  readonly copyVariant?: ExplainerSubject
}

/** Law 304/2022 on the organisation of the courts, in the site's legislation (`CourtCodesLine` and the page's Markdown). */
export const COURT_COSTS_LAW_ACT = '133621'

export const EXPLAINER_COPY = {
  ro: {
    showLess: 'Arată mai puțin',
    showMore: 'Citește mai mult',
    cityHall: {
      aggregatedPrimary:
        'Datele din această pagină vin din execuții bugetare agregate la nivel de ordonator principal de credite. Asta înseamnă că totalurile includ atât finanțele primăriei, cât și instituțiile finanțate prin același ordonator principal.',
      detailedPrimary:
        'Datele din această pagină arată doar execuțiile raportate direct de primărie. În acest mod, instituțiile finanțate prin același ordonator principal nu mai sunt incluse în totalurile și graficele principale.',
      aggregatedSecondary:
        'Sumele pot fi mai mari decât aparatul propriu al primăriei: ele reflectă banii administrați împreună cu instituțiile subordonate din aceeași structură de finanțare.',
      detailedSecondary:
        'Dacă revii la varianta agregată, sumele pot fi mai mari decât aparatul propriu al primăriei, pentru că includ și instituțiile subordonate din aceeași structură de finanțare.',
      expandedContext:
        'În practică, această vedere este utilă când vrei imaginea completă a banilor administrați de primărie. O vedere detaliată, la nivel de instituție sau linie bugetară, poate arăta alte totaluri pentru că separă primăria de fiecare instituție subordonată și coboară mai mult în structură.',
    },
    entity: {
      aggregatedPrimary:
        'Datele din această pagină vin din execuții bugetare agregate la nivel de ordonator principal de credite. Asta înseamnă că totalurile includ atât execuțiile raportate direct de entitate, cât și instituțiile finanțate prin același ordonator principal.',
      detailedPrimary:
        'Datele din această pagină arată doar execuțiile raportate direct de această entitate. În acest mod, instituțiile finanțate prin același ordonator principal nu mai sunt incluse în totalurile și graficele principale.',
      aggregatedSecondary:
        'Sumele pot fi mai mari decât execuțiile directe ale entității: ele reflectă banii administrați împreună cu instituțiile din aceeași structură de finanțare.',
      detailedSecondary:
        'Dacă revii la varianta agregată, sumele pot fi mai mari decât execuțiile directe ale entității, pentru că includ și instituțiile din aceeași structură de finanțare.',
      expandedContext:
        'În practică, această vedere este utilă când vrei imaginea completă a banilor administrați prin același ordonator principal de credite. O vedere detaliată, la nivel de entitate sau linie bugetară, poate arăta alte totaluri pentru că separă fiecare entitate și coboară mai mult în structură.',
    },
    secondaryCreditor: {
      aggregatedPrimary:
        'Datele din această pagină vin din execuții bugetare agregate la nivel de ordonator secundar de credite. Asta înseamnă că totalurile includ atât execuțiile raportate direct de entitate, cât și instituțiile finanțate prin ea.',
      detailedPrimary:
        'Datele din această pagină arată doar execuțiile raportate direct de această entitate. Instituțiile finanțate prin ea nu sunt incluse.',
      aggregatedSecondary:
        'Sumele pot fi mai mari decât execuțiile directe ale entității: ele reflectă banii administrați împreună cu instituțiile din aceeași structură de finanțare.',
      detailedSecondary:
        'Dacă revii la varianta agregată, sumele pot fi mai mari decât execuțiile directe ale entității, pentru că includ și instituțiile din aceeași structură de finanțare.',
      expandedContext:
        'În practică, această vedere este utilă când vrei imaginea completă a banilor administrați prin același ordonator secundar de credite. O vedere detaliată, la nivel de entitate sau linie bugetară, poate arăta alte totaluri pentru că separă fiecare entitate și coboară mai mult în structură.',
    },
    inflationAdjusted:
      'Sumele sunt ajustate la inflație, iar valorile din anii anteriori sunt recalculate în prețurile aceluiași an de referință.',
    inflationContext:
      'Ajustarea la inflație folosește indicele prețurilor de consum (IPC) publicat de INS. Fără această ajustare, sumele din anii anteriori par mai mici decât sunt în realitate, deoarece inflația erodează puterea de cumpărare a banului. De exemplu, 1 milion RON în 2015 avea o putere de cumpărare semnificativ mai mare decât în anul selectat pentru comparație. Ajustarea elimină acest efect, astfel încât creșterile sau scăderile pe care le vezi reflectă schimbări reale în cheltuieli sau venituri, nu doar efectul inflației.',
  },
  en: {
    showLess: 'Show less',
    showMore: 'Read more',
    cityHall: {
      aggregatedPrimary:
        'This page uses aggregate execution data at the main-creditor level. That means the totals include both the city hall and the institutions financed through the same main creditor.',
      detailedPrimary:
        'This page shows only the execution reported directly by the city hall. In this mode, institutions financed through the same main creditor are excluded from the main totals and charts.',
      aggregatedSecondary:
        'Totals can be higher than the city hall apparatus alone because they reflect money managed together with subordinate institutions in the same funding structure.',
      detailedSecondary:
        'If you switch back to the aggregate view, totals can be higher than the city hall apparatus alone because they also include subordinate institutions in the same funding structure.',
      expandedContext:
        'In practice, this view is useful when you want the full picture of the money managed by the city hall. A detailed view, at institution or budget-line level, can show different totals because it separates the city hall from each subordinate institution and goes deeper into the structure.',
    },
    entity: {
      aggregatedPrimary:
        'This page uses aggregate execution data at the main-creditor level. That means the totals include both the execution reported directly by the entity and the institutions financed through the same main creditor.',
      detailedPrimary:
        'This page shows only the execution reported directly by this entity. In this mode, institutions financed through the same main creditor are excluded from the main totals and charts.',
      aggregatedSecondary:
        'Totals can be higher than the entity direct execution alone because they reflect money managed together with institutions in the same funding structure.',
      detailedSecondary:
        'If you switch back to the aggregate view, totals can be higher than the entity direct execution alone because they also include institutions in the same funding structure.',
      expandedContext:
        'In practice, this view is useful when you want the full picture of the money managed through the same main creditor. A detailed view, at entity or budget-line level, can show different totals because it separates each entity and goes deeper into the structure.',
    },
    secondaryCreditor: {
      aggregatedPrimary:
        'This page uses aggregate execution data at the secondary-creditor level. That means the totals include both the execution reported directly by the entity and the institutions financed through it.',
      detailedPrimary:
        'This page shows only the execution reported directly by this entity. Institutions financed through it are not included.',
      aggregatedSecondary:
        'Totals can be higher than the entity direct execution alone because they reflect money managed together with institutions in the same funding structure.',
      detailedSecondary:
        'If you switch back to the aggregate view, totals can be higher than the entity direct execution alone because they also include institutions in the same funding structure.',
      expandedContext:
        'In practice, this view is useful when you want the full picture of the money managed through the same secondary creditor. A detailed view, at entity or budget-line level, can show different totals because it separates each entity and goes deeper into the structure.',
    },
    inflationAdjusted:
      'Amounts are inflation-adjusted, and earlier years are recalculated using the same reference-year prices.',
    inflationContext:
      'Inflation adjustment uses the consumer price index published by the National Institute of Statistics. Without this adjustment, values from earlier years look smaller than they really are because inflation reduces purchasing power. For example, 1 million RON in 2015 had significantly more purchasing power than in the selected comparison year. The adjustment removes that effect so the increases or decreases you see reflect real changes in spending or revenue, not inflation alone.',
  },
} as const

export const SUBJECT_COPY = { 'city-hall': 'cityHall', entity: 'entity', 'secondary-creditor': 'secondaryCreditor' } as const satisfies Record<ExplainerSubject, keyof typeof EXPLAINER_COPY.ro>

/**
 * The explainer's first paragraph for the page's markdown for agents: what the
 * totals cover for this report type, and the inflation note when amounts are
 * adjusted (the page says that note in its warning line, with the base year).
 */
export function resolveEntityExplainerParagraph({
  locale,
  reportType,
  inflationAdjusted,
  copyVariant = 'city-hall',
}: ChallengeEntityAnalysisExplainerProps): string {
  const copy = EXPLAINER_COPY[locale]
  const subjectCopy = copy[SUBJECT_COPY[copyVariant]]
  const primary = reportType !== 'DETAILED' ? subjectCopy.aggregatedPrimary : subjectCopy.detailedPrimary
  return inflationAdjusted ? `${primary} ${copy.inflationAdjusted}` : primary
}
