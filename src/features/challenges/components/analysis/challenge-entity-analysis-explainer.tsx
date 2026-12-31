import { t } from '@lingui/core/macro'
import { Info } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { EXPLAINER_COPY, SUBJECT_COPY, type ChallengeEntityAnalysisExplainerProps } from './challenge-entity-analysis-explainer-copy'
import {
  CHALLENGE_ENTITY_EXPLAINER_CARD_CLASS_NAME,
  CHALLENGE_ENTITY_EXPLAINER_CONTENT_CLASS_NAME,
} from './challenge-entity-analysis-frames'
import { unadjustedYearMessage } from './challenge-entity-unadjusted-year'
import { WarningLine } from './challenge-entity-warning-line'

type ExplainerProps = ChallengeEntityAnalysisExplainerProps & {
  /** The institution makes no other report than the shown one: nothing is said of another. */
  readonly onlyReport?: boolean
  /** The API's CPI base year: the warning on real values names its prices. */
  readonly realBaseYear?: number | null
  /** Switches the page to nominal values; absent, the warning offers no switch (a route that forces the setting). */
  readonly onShowNominal?: () => void
  /** The selected year has no price index yet: its amounts are nominal, and the warning says so instead. */
  readonly notAdjustedYear?: number | null
  /** A court with two fiscal codes: what the other one has, before everything else. */
  readonly courtLine?: ReactNode
  /** The report-type line for an entity whose totals include the institutions it funds; it takes the primary paragraph's place. */
  readonly reportLine?: ReactNode
  /** The transfers line: their amount and the switch to leave them out. */
  readonly transfersLine?: ReactNode
  /** The transfers' long text, behind „Citește mai mult". */
  readonly transfersDetail?: ReactNode
}

export function ChallengeEntityAnalysisExplainer({
  locale,
  reportType,
  inflationAdjusted,
  copyVariant = 'city-hall',
  onlyReport = false,
  realBaseYear = null,
  onShowNominal,
  notAdjustedYear = null,
  courtLine,
  reportLine,
  transfersLine,
  transfersDetail,
}: ExplainerProps) {
  const [isExpanded, setIsExpanded] = useState(false)
  const copy = EXPLAINER_COPY[locale]
  const subjectCopy = copy[SUBJECT_COPY[copyVariant]]
  const primaryParagraph =
    reportType !== 'DETAILED'
      ? subjectCopy.aggregatedPrimary
      : subjectCopy.detailedPrimary
  const secondaryParagraph =
    reportType !== 'DETAILED'
      ? subjectCopy.aggregatedSecondary
      : subjectCopy.detailedSecondary
  return (
    <Card className={CHALLENGE_ENTITY_EXPLAINER_CARD_CLASS_NAME}>
      <CardContent className={CHALLENGE_ENTITY_EXPLAINER_CONTENT_CLASS_NAME}>
        <div className="flex items-start gap-3 sm:gap-4">
          <Info
            className="mt-1 h-4 w-4 shrink-0 text-muted-foreground"
            aria-hidden="true"
          />

          <div className="min-w-0 flex-1 space-y-3">
            {courtLine}
            {/* The report line says what the primary paragraph says, shorter: the paragraph moves behind „Citește mai mult". */}
            {reportLine ?? (
              <p className="text-[13px] leading-6 text-foreground sm:text-sm sm:leading-7 md:text-[1.05rem]">
                {primaryParagraph}
              </p>
            )}
            {transfersLine}

            {/* Real values are a choice the reader may not know they made (a link, a stored preference): said once, with the way back. */}
            {inflationAdjusted ? (
              <WarningLine
                testId="real-values-warning"
                text={
                  notAdjustedYear !== null
                    ? unadjustedYearMessage(notAdjustedYear)
                    : realBaseYear === null
                      ? t`Sumele sunt în termeni reali, ajustate cu inflația.`
                      : t`Sumele sunt în termeni reali (prețuri ${realBaseYear}), ajustate cu inflația.`
                }
                action={onShowNominal ? (
                  <Button type="button" variant="link" className="h-auto p-0 text-sm font-semibold" onClick={onShowNominal}>
                    {t`Arată valorile nominale`}
                  </Button>
                ) : null}
              />
            ) : null}

            {isExpanded ? (
              <div className="space-y-3">
                {reportLine ? <p className="text-sm leading-6 text-muted-foreground">{primaryParagraph}</p> : null}
                {onlyReport ? null : <p className="text-sm leading-6 text-muted-foreground">{secondaryParagraph}</p>}
                <p className="text-sm leading-6 text-muted-foreground">
                  {subjectCopy.expandedContext}
                </p>
                {inflationAdjusted ? (
                  <p className="text-sm leading-6 text-muted-foreground">
                    {copy.inflationContext}
                  </p>
                ) : null}
                {transfersDetail}
              </div>
            ) : null}

            <div className="flex items-center pt-1">
              <Button
                type="button"
                variant="link"
                className="h-auto justify-start px-0 text-sm font-semibold"
                onClick={() => setIsExpanded((currentValue) => !currentValue)}
                aria-expanded={isExpanded}
              >
                {isExpanded ? copy.showLess : copy.showMore}
              </Button>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
