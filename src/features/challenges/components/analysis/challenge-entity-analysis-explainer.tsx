import { Info } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { EXPLAINER_COPY, type ChallengeEntityAnalysisExplainerProps } from './challenge-entity-analysis-explainer-copy'
import {
  CHALLENGE_ENTITY_EXPLAINER_CARD_CLASS_NAME,
  CHALLENGE_ENTITY_EXPLAINER_CONTENT_CLASS_NAME,
} from './challenge-entity-analysis-frames'

export function ChallengeEntityAnalysisExplainer({
  locale,
  reportType,
  inflationAdjusted,
  copyVariant = 'city-hall',
}: ChallengeEntityAnalysisExplainerProps) {
  const [isExpanded, setIsExpanded] = useState(false)
  const copy = EXPLAINER_COPY[locale]
  const subjectCopy =
    copyVariant === 'entity' ? copy.entity : copy.cityHall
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
            <p className="text-[13px] leading-6 text-foreground sm:text-sm sm:leading-7 md:text-[1.05rem]">
              {primaryParagraph}
              {inflationAdjusted
                ? ` ${copy.inflationAdjusted}`
                : null}
            </p>

            {isExpanded ? (
              <div className="space-y-3">
                <p className="text-sm leading-6 text-muted-foreground">
                  {secondaryParagraph}
                </p>
                <p className="text-sm leading-6 text-muted-foreground">
                  {subjectCopy.expandedContext}
                </p>
                {inflationAdjusted ? (
                  <p className="text-sm leading-6 text-muted-foreground">
                    {copy.inflationContext}
                  </p>
                ) : null}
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
