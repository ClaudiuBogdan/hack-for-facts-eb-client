import { useState, type ReactNode } from 'react'
import { plural, t } from '@lingui/core/macro'
import { countText, entityNoun, formatCount, formatFactor, formatShare, formatValue, unusualCountText } from '../stats/format'
import type { Axis } from '../stats/scale'
import { MIN_VALUES, type Unusual, type UnusualPresetId, type UnusualRank } from '../stats/stats'
import { PlaceTable } from './place-table'
import { LIST_LIMIT, type SeriesFacts } from './report-layout'
import { ReportSection, SectionNote, ShowAllButton } from './report-parts'
import { StripChart } from './strip'
import { UnusualRuleControl, UnusualRuleExplainer } from './unusual-rule-control'

/**
 * „Valori neobișnuite”: the places past the rule's fences (Tukey's, at the reader's k), counted truly, drawn as a strip
 * of every place and listed, the farthest first. Fewer than eight values: no rule, said so.
 */

export interface UnusualSectionProps {
  readonly facts: SeriesFacts
  readonly axis: Axis
  readonly width: number
  readonly unusual: Unusual
  readonly ranks: readonly UnusualRank[]
  /** What each preset would count on this series, on its own scale. */
  readonly presetCounts: Readonly<Record<UnusualPresetId, number>>
  readonly onKChange: (k: number) => void
  /** Under the strip: a money total's hint that large values follow a place's size. */
  readonly hint?: ReactNode
}

export function UnusualSection({ facts, axis, width, unusual, ranks, presetCounts, onKChange, hint }: Readonly<UnusualSectionProps>) {
  const { series, vector, summary, kind, nameOf, onShow } = facts
  const [showAll, setShowAll] = useState(false)
  const [activeKey, setActiveKey] = useState<string | undefined>(undefined)
  const total = unusual.lowCount + unusual.highCount
  const shown = showAll ? ranks : ranks.slice(0, LIST_LIMIT)
  const noun = entityNoun(kind)
  const count = countText(kind, summary.n)

  let body: ReactNode
  if (unusual.status === 'too_few') {
    const min = MIN_VALUES
    body = <SectionNote>{t`There are only ${count}. The rule needs at least ${min} to tell what is unusual.`}</SectionNote>
  } else if (unusual.status === 'constant') {
    body = <SectionNote>{t`All the values are equal: nothing stands out.`}</SectionNote>
  } else {
    const median = formatValue(summary.median, series.unit)
    const others = countText(kind, total)
    const unusualCount = unusualCountText(kind, total)
    const high = formatCount(unusual.highCount)
    const low = formatCount(unusual.lowCount)
    const share = formatShare(total, summary.n)
    const headline =
      unusual.status === 'concentrated'
        ? plural(total, {
            one: `At least half have the same value (${median}). ${others} has another.`,
            other: `At least half have the same value (${median}). ${others} have another.`,
          })
        : total === 0
          ? t`No unusual value: all lie between the fences.`
          : t`${unusualCount}: ${high} far above, ${low} far below.`
    body = (
      <>
        <p className="text-base font-semibold" data-unusual-headline="">
          {headline}
        </p>
        {total > 0 ? <p className="mt-0.5 text-sm text-muted-foreground">{t`That is ${share} of ${count}.`}</p> : null}
        <div className="mt-3">
          <StripChart vector={vector} axis={axis} summary={summary} unusual={unusual} unit={series.unit} nameOf={nameOf} width={width} activeKey={activeKey} />
        </div>
        {hint}
        {total > 0 ? (
          <div className="mt-4">
            <PlaceTable
              label={t`The unusual values, the farthest first`}
              kind={kind}
              valueHead={t`Value`}
              extraHead={t`Against the median`}
              rows={shown.map((rank) => {
                const value = vector.values[rank.index]!
                return {
                  key: vector.keys[rank.index]!,
                  place: nameOf(vector.keys[rank.index]!),
                  value: formatValue(value, series.unit),
                  extra: summary.median > 0 ? formatFactor(value / summary.median) : '–',
                  extraNote: rank.side === 'high' ? t`far above` : t`far below`,
                  side: rank.side,
                }
              })}
              onShow={onShow}
              activeKey={activeKey}
              onActive={setActiveKey}
            />
            <ShowAllButton shown={LIST_LIMIT} total={ranks.length} expanded={showAll} onToggle={() => setShowAll(!showAll)} />
          </div>
        ) : null}
      </>
    )
  }

  // With IQR = 0 every k gives the same count, so only a rule that can move offers the presets.
  const controls =
    unusual.status === 'ok' || unusual.status === 'concentrated' ? (
      <>
        {unusual.status === 'ok' ? <UnusualRuleControl k={unusual.k} onChange={onKChange} /> : null}
        <UnusualRuleExplainer k={unusual.k} scale={unusual.scale} counts={presetCounts} kind={kind} alike={unusual.status === 'concentrated'} />
      </>
    ) : undefined

  return (
    <ReportSection id="unusual" title={t`Unusual values`} lead={t`${noun} with values far above or far below the others.`} controls={controls}>
      {body}
    </ReportSection>
  )
}
