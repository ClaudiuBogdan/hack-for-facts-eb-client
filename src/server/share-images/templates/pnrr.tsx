// Share image for /pnrr: the plan's allocation, where it goes by component, and how far the projects are.
import type { ReactElement } from 'react'
import { contentWidth, Figures, Headline, ShareCanvas, Spacer, SQUARE_SAFE_WIDTH, Stack100, type ShareImageLocale, type StackSegment } from './parts'
import type { ShareTheme } from './theme'

export type PnrrShareData = {
  readonly snapshot: string
  readonly allocated: string
  readonly projects: string
  readonly components: readonly StackSegment[]
  readonly finishedShare: string
  readonly finishedProjects: string
  readonly loan: string
  readonly loanShare: string
  readonly noFinancialProgress: string
}

const TEXT = {
  ro: {
    section: 'PNRR',
    source: 'MIPE',
    title: 'Planul Național de Redresare și Reziliență',
    allocated: 'alocate prin Planul Național de Redresare și Reziliență',
    projects: (count: string) => `${count} proiecte`,
    components: 'Pe componente, din fiecare 100 de euro',
    finished: 'Marcate finalizate',
    finishedNote: (count: string) => `din valoare · ${count} proiecte`,
    loan: 'Din împrumut',
    noProgress: 'Fără date financiare',
    noProgressNote: 'proiecte, nepublicate',
  },
  en: {
    section: 'PNRR',
    source: 'MIPE',
    title: 'National Recovery and Resilience Plan',
    allocated: 'allocated by the National Recovery and Resilience Plan',
    projects: (count: string) => `${count} projects`,
    components: 'By component, out of every 100 euro',
    finished: 'Marked finished',
    finishedNote: (count: string) => `of value · ${count} projects`,
    loan: 'From the loan',
    noProgress: 'No financial data',
    noProgressNote: 'projects, unpublished',
  },
} as const

export function renderPnrrShare({ data, locale, theme, logo }: { readonly data: PnrrShareData; readonly locale: ShareImageLocale; readonly theme: ShareTheme; readonly logo: string }): ReactElement {
  const text = TEXT[locale]
  return (
    <ShareCanvas chrome={{ theme, logo, section: text.section, period: data.snapshot, source: text.source }}>
      <Headline theme={theme} size={124} width={Math.min(contentWidth(), SQUARE_SAFE_WIDTH)} figure={{ value: data.allocated, label: text.allocated, note: text.projects(data.projects) }} />
      <Spacer />
      <Stack100 theme={theme} width={contentWidth()} title={text.components} segments={data.components} />
      <Spacer />
      <Figures
        theme={theme}
        figures={[
          { label: text.finished, value: data.finishedShare, note: text.finishedNote(data.finishedProjects) },
          { label: text.loan, value: data.loan, note: data.loanShare },
          { label: text.noProgress, value: data.noFinancialProgress, note: text.noProgressNote },
        ]}
      />
    </ShareCanvas>
  )
}
