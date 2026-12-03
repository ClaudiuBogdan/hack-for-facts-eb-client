import { t } from '@lingui/core/macro'

import { enterpriseCount } from '@/features/public-enterprises/lib/hub-format'
import type { EnterprisesModel } from './entity-connected-data'
import { formatCount, formatDay, listParts, type Fact, type PageLocale } from './entity-connected-format'
import { CardFigures, ConnectedCard, TallyBar } from './entity-connected-parts'

/**
 * The main view's „Întreprinderi publice" card, right under „Instituții subordonate": the count in the head's chip,
 * three of the portfolio's counts, ANAF's word on them as a tally, the snapshot's date, the way to the view. Counts of
 * enterprises, never money summed across them (§12.4).
 */
export function EnterprisesCard({ model, locale, onOpen }: { readonly model: EnterprisesModel; readonly locale: PageLocale; readonly onOpen: () => void }) {
  const snapshot = formatDay(model.portfolio.generatedAt, locale)
  return (
    <ConnectedCard
      id="entity-card-enterprises"
      title={t`Întreprinderi publice`}
      chip={enterpriseCount(model.rows.length, locale)}
      description={t`Întreprinderile pe care instituția le controlează, după lista ANAF și anunțurile AMEPIP.`}
      note={snapshot ? t`Instantaneul din ${snapshot}.` : null}
      action={t`Vezi întreprinderile`}
      onAction={onOpen}
    >
      <CardFigures facts={cardFacts(model, locale)} />
      <TallyBar parts={listParts(model)} label={t`Starea în lista ANAF`} locale={locale} />
    </ConnectedCard>
  )
}

/**
 * The card's three counts, with the authority page's rules (`figuresOf` in `authority-portfolio-page.tsx`): the loss
 * count only where some reported a result, the SEAP count a floor („≥") where SEAP left reads unanswered, and gone
 * where it answered for none.
 */
function cardFacts(model: EnterprisesModel, locale: PageLocale): readonly Fact[] {
  const { figures, rows, portfolio } = model
  const total = rows.length
  const year = portfolio.financialYear
  return [
    { key: 'filed', value: formatCount(figures.filed, locale), label: t`cu bilanț pe ${year}`, note: t`din ${formatCount(total, locale)}` },
    ...(figures.netReported > 0
      ? [{ key: 'loss', value: formatCount(figures.loss, locale), label: t`pe pierdere în ${year}`, note: t`din ${formatCount(figures.netReported, locale)} cu rezultat raportat` }]
      : []),
    ...(figures.buyers > 0 || figures.buyersUnknown < total
      ? [
          {
            key: 'buyers',
            value: figures.buyersUnknown > 0 ? t`≥ ${formatCount(figures.buyers, locale)}` : formatCount(figures.buyers, locale),
            label: t`cumpără prin SEAP`,
            note: `${portfolio.seapSpan.from.slice(0, 4)}–${portfolio.seapSpan.to.slice(0, 4)}`,
          },
        ]
      : []),
  ]
}
