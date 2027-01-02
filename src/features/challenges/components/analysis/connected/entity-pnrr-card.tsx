import { t } from '@lingui/core/macro'

import type { PnrrModel } from './entity-connected-data'
import { formatCount, formatDay, formatPercent, paidDateText, projectsPhrase, statusParts, valueText, type Fact, type PageLocale } from './entity-connected-format'
import { CardFigures, ConnectedCard, NotRead, QuietValue, TallyBar } from './entity-connected-parts'

/**
 * The main view's „PNRR" card, under the enterprises card (or right under „Instituții subordonate" where there is
 * none): the count of projects in the head's chip, the beneficiary's own reported value and mean physical progress,
 * the projects by MIPE's status, the release's date, the way to the view. One beneficiary's sums are its own.
 */
export function PnrrCard({ model, locale, onOpen }: { readonly model: PnrrModel; readonly locale: PageLocale; readonly onOpen: () => void }) {
  const asOf = formatDay(model.asOf, locale)
  return (
    <ConnectedCard
      id="entity-card-pnrr"
      title={t`PNRR`}
      chip={projectsPhrase(model.projectCount, locale)}
      description={t`Proiectele în care instituția e beneficiar, după datele MIPE.`}
      note={[asOf ? t`Datele MIPE din ${asOf}.` : null, model.financial ? paidDateText() : null].filter(Boolean).join(' ')}
      action={t`Vezi proiectele`}
      onAction={onOpen}
    >
      {model.projects.kind === 'error' ? <NotRead what={t`Valorile proiectelor`} retry={model.projects.retry} /> : <CardFigures facts={cardFacts(model, locale)} />}
      <TallyBar parts={statusParts(model)} label={t`Proiectele după stare`} locale={locale} />
    </ConnectedCard>
  )
}

/** Value and mean physical progress: the beneficiary's own, over its own projects; words while the rows read. */
function cardFacts(model: PnrrModel, locale: PageLocale): readonly Fact[] {
  const reading = model.projects.kind === 'loading'
  const value = valueText(model, locale)
  const partial = model.value !== null && model.value.covered < model.projectCount
  return [
    {
      key: 'value',
      value: value ?? <QuietValue>{reading ? t`se citește…` : t`nicio valoare raportată`}</QuietValue>,
      label: t`valoarea raportată a proiectelor`,
      note: partial && model.value ? t`din ${formatCount(model.value.covered, locale)} proiecte cu valoare` : undefined,
    },
    {
      key: 'physical',
      value: model.physical ? formatPercent(model.physical.mean, locale) : <QuietValue>{reading ? t`se citește…` : t`neraportat`}</QuietValue>,
      label: t`progres fizic mediu`,
      note: model.financial ? t`financiar: ${formatPercent(model.financial.mean, locale)}` : undefined,
    },
  ]
}
