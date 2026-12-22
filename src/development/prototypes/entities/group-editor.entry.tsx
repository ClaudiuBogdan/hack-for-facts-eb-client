import { Link } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { ChevronDown, Layers, Link2, SlidersHorizontal } from 'lucide-react'

import { RuledFrame } from '@/components/landing-skin/ruled-frame'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { CHOICE, LINK, Segments } from '@/features/public-institutions/components/public-institutions-head'
import { cn } from '@/lib/utils'
import { DEFAULT_SELECTED_YEAR } from '@/schemas/chart-defaults'
import { keepLanguage } from './group-editor.create'
import { PROTOTYPE_MARKER } from './group-editor.data'

/** Fixed in both languages, whatever the page's own: the row is here to be measured. The English is the site's own, but `group`. */
const WORDS = {
  ro: {
    spending: 'Cheltuieli',
    income: 'Venituri',
    year: 'Anul',
    total: 'Total',
    perCapita: 'Pe locuitor',
    main: 'Principal',
    mainLong: 'Ordonator principal',
    detailed: 'Detaliat',
    filters: 'Filtre',
    questions: 'Întrebări',
    group: 'Creează un grup',
  },
  en: {
    spending: 'Spending',
    income: 'Revenue',
    year: 'Year',
    total: 'Total',
    perCapita: 'Per resident',
    main: 'Main',
    mainLong: 'Main authorising officer',
    detailed: 'Detailed',
    filters: 'Filters',
    questions: 'Questions',
    group: 'Create a group',
  },
} as const

const YEAR = String(DEFAULT_SELECTED_YEAR)
const nothing = () => undefined

type ControlRowProps = {
  readonly language: 'ro' | 'en'
  readonly withGroup: boolean
  /** 12 px between the links on a phone, in place of 20. */
  readonly tight?: boolean
  /** With one filter on: its count stands beside „Filtre". */
  readonly filtered?: boolean
}

/** A copy of the control row of `/public-institutions`, with its own classes; only the new link works. */
function ControlRow({ language, withGroup, tight = false, filtered = false }: ControlRowProps) {
  const words = WORDS[language]
  return (
    <div lang={language} className="flex flex-wrap items-center gap-x-2 gap-y-2 sm:gap-x-5 sm:gap-y-3">
      <span className="flex flex-wrap items-center gap-2">
        <span className="flex flex-wrap items-center gap-2">
          <Segments
            label={`${words.spending}, ${words.income}`}
            value="ch"
            options={[
              { id: 'ch', text: words.spending },
              { id: 'vn', text: words.income },
            ]}
            onChange={nothing}
          />
          <Select value={YEAR}>
            <SelectTrigger aria-label={words.year} className={CHOICE}>
              <span className="text-muted-foreground">{words.year}:</span>
              <span className="max-w-[9rem] truncate font-semibold sm:max-w-[14rem]">
                <SelectValue />
              </span>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={YEAR}>{YEAR}</SelectItem>
            </SelectContent>
          </Select>
        </span>
        <span className="flex flex-wrap items-center gap-2">
          <Segments
            label={`${words.total}, ${words.perCapita}`}
            value="total"
            options={[
              { id: 'total', text: words.total },
              { id: 'per_capita', text: words.perCapita },
            ]}
            onChange={nothing}
          />
          <Segments
            label={`${words.main}, ${words.detailed}`}
            value="principal"
            options={[
              {
                id: 'principal',
                text: (
                  <>
                    <span className="sm:hidden">{words.main}</span>
                    <span className="hidden sm:inline">{words.mainLong}</span>
                  </>
                ),
              },
              { id: 'detailed', text: words.detailed },
            ]}
            onChange={nothing}
          />
        </span>
      </span>
      <span className={cn('flex flex-wrap items-center gap-x-5 gap-y-1', tight && 'gap-x-3 sm:gap-x-5')}>
        <button type="button" className={LINK}>
          <SlidersHorizontal className="size-3.5" aria-hidden="true" />
          {words.filters}
          {filtered ? <span className="ml-0.5 bg-foreground px-1.5 py-px text-xs tabular-nums text-background">1</span> : null}
        </button>
        <button type="button" className={LINK}>
          {words.questions}
          <ChevronDown className="size-3.5" aria-hidden="true" />
        </button>
        {withGroup ? (
          <Link
            to="/development/$"
            params={{ _splat: 'entities/group-editor' }}
            search={((previous: Record<string, unknown>) => ({ ...keepLanguage(previous), v: 'creare' })) as never}
            className={LINK}
          >
            <Layers className="size-3.5" aria-hidden="true" />
            {words.group}
          </Link>
        ) : null}
        <button type="button" className={LINK} aria-label={language === 'ro' ? 'Copiază linkul' : 'Copy link'}>
          <Link2 className="size-4" aria-hidden="true" />
        </button>
      </span>
    </div>
  )
}

/** Where a reader finds the editor: one more quiet link in the row of `/public-institutions`, beside the row as it is now. */
export function GroupEditorEntry() {
  const forms = [
    { key: 'now', title: t`azi`, withGroup: false, tight: false },
    { key: 'new', title: t`cu linkul nou`, withGroup: true, tight: false },
    { key: 'tight', title: t`cu linkul nou, spații mai mici pe telefon`, withGroup: true, tight: true },
  ]
  const rows = (['ro', 'en'] as const).flatMap((language) =>
    forms.flatMap(({ key, title, withGroup, tight }) =>
      [false, true].map((filtered) => ({
        key: `${language}-${key}${filtered ? '-filter' : ''}`,
        title: `${language === 'ro' ? t`Română` : t`Engleză`}, ${title}${filtered ? `, ${t`cu un filtru activ`}` : ''}`,
        row: <ControlRow language={language} withGroup={withGroup} tight={tight} filtered={filtered} />,
      })),
    ),
  )
  return (
    <div data-dev-marker={PROTOTYPE_MARKER} className="w-full bg-background [font-feature-settings:'ss03']">
      <RuledFrame className="divide-y py-6">
        {rows.map(({ key, title, row }) => (
          <section key={key} data-row={key} className="space-y-3 py-6">
            <h2 className="text-xs text-muted-foreground">{title}</h2>
            {row}
          </section>
        ))}
      </RuledFrame>
    </div>
  )
}
