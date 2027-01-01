import type { ComponentProps } from 'react'
import { Link } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { useLinkLanguage } from '@/lib/hooks/use-link-language'
import type { ProcurementProfileAwardOrder } from '@/schemas/procurement-buyer'
import { useBuyerContractAwardTotals } from '../../hooks/use-procurement-contract-award'
import { institutionLinkOf, linkedSupplierCode, sellerName, supplierRowName } from '../../lib/buyer-links'
import { daSupplierName, perResident, type BuyerProfile } from '../../lib/buyer-model'
import { buyerKind, concentrationLede, concentrationOf, countyName, directFromText, procedureLede, steadyLede } from '../../lib/buyer-text'
import { caWindowOf } from '../../lib/contract-award-model'
import { countText, directPurchasesCount } from '../../lib/home-format'
import { DIRECT_COMPARABLE_FROM } from '../../lib/home-model'
import { periodYear } from '../../lib/profile-period'
import { periodText } from '../../lib/profile-period-text'
import { daSuppliersUnavailableText } from '../../lib/withheld-party'
import { CompactRank, PairPurchasesLink } from '../profile/compact-rank'
import { PeriodContracts } from '../profile/contracts-band'
import { PartyYearsMatrix } from '../profile/party-years-matrix'
import { ReadingBand } from '../profile/profile-bands'
import { rankLines } from '../profile/rank-lines'
import { SuppliersNote } from '../profile/suppliers-note'
import { Band, CAPTION_CLASS, EMPTY_CLASS, QUIET_NOTE_CLASS } from '../supplier/supplier-parts'

/**
 * The institution page's own bands: from whom it buys directly, its contract
 * awards, and what the page is about. What it draws as a firm's page does is
 * in `../profile/`. Each band keeps its caveats behind the one marker in its
 * title, and every link into the analysis carries the institution.
 *
 * Every supplier is named by the API's own bucket (`supplierRowName`,
 * `daSupplierName`): a reserved group by what it holds, and never linked.
 * No firm's county is shown or linked (owner, 18 November and 1 December 2026).
 */

/** The prefix of the page's band titles' ids. */
export const INSTITUTION_IDS = 'institution'

const SUPPLIERS_SHOWN = 10

export function InstitutionBand(props: Omit<ComponentProps<typeof Band>, 'idPrefix'>) {
  return <Band idPrefix={INSTITUTION_IDS} {...props} />
}

/** From whom: the period's first firms in one line each, beside the ones it returns to year after year. */
export function WhoBand({ profile }: { readonly profile: BuyerProfile }) {
  const matrix = profile.supplierYears
  const steady = matrix.length > 0 ? steadyLede(profile, matrix, profile.latest) : null
  const language = useLinkLanguage()
  return (
    <InstitutionBand
      id="de-la-cine"
      title={<Trans>De la cine cumpără direct</Trans>}
      lede={concentrationLede(profile, concentrationOf(profile))}
      analysis={
        (profile.direct.count ?? 0) > 0
          ? {
              search: institutionLinkOf(profile.identity.cui, { tip: 'directe', period: profile.period, dupa: 'firma' }),
              hint: t`firmele de la care instituția a cumpărat direct în perioadă, în analiză`,
              kind: 'band-suppliers',
            }
          : undefined
      }
      note={
        <p>
          <Trans>
            Furnizorii apar așa cum îi publică sursa: persoanele fizice sunt un singur grup, fără nume. O firmă înregistrată cu două coduri fiscale apare de două ori, așa că partea
            celor mai mari poate fi mai mare decât arată lista.
          </Trans>
        </p>
      }
    >
      <div className="grid gap-10 lg:grid-cols-12 lg:gap-12">
        <div className="min-w-0 lg:col-span-5">
          <h3 className={CAPTION_CLASS}>
            <Trans>Primii furnizori, {periodText(profile.period)}</Trans>
          </h3>
          <FirstSuppliers profile={profile} />
        </div>
        {matrix.length > 1 ? (
          <div className="min-w-0 lg:col-span-7">
            <h3 className={CAPTION_CLASS}>
              <Trans>Cei mai mari din {DIRECT_COMPARABLE_FROM} încoace, an de an</Trans>
            </h3>
            {steady ? <p className={`mt-1 ${QUIET_NOTE_CLASS}`}>{steady}</p> : null}
            <PartyYearsMatrix
              className="mt-3"
              rows={matrix}
              year={periodYear(profile.period)}
              kind="supplier"
              nameOf={(code) => sellerName(code, (cui) => daSupplierName(profile, cui))}
              linked={(code) => profile.daLinked.has(code)}
              language={language}
              caption={t`Achiziții directe de la fiecare firmă, pe ani, lei fără TVA`}
              tips
            />
          </div>
        ) : null}
      </div>
      {profile.namesUnread ? (
        <p className={`mt-6 ${QUIET_NOTE_CLASS}`}>
          <Trans>Numele firmelor și anii lor nu s-au putut citi acum: firmele apar cu codul fiscal.</Trans>
        </p>
      ) : null}
    </InstitutionBand>
  )
}

function FirstSuppliers({ profile }: { readonly profile: BuyerProfile }) {
  const language = useLinkLanguage()
  const year = periodYear(profile.period)
  const rows = profile.directSuppliers?.rows.slice(0, SUPPLIERS_SHOWN) ?? []
  if (rows.length === 0) {
    return (
      <p className={`mt-3 ${EMPTY_CLASS}`}>
        {/* „None" only when none counts: a ranking the API does not give now is said as that. */}
        {profile.direct.count === 0 ? <Trans>Nicio achiziție directă în {periodText(profile.period)}.</Trans> : daSuppliersUnavailableText()}
      </p>
    )
  }
  const { cui, name: buyer } = profile.identity
  const bucketOf = (row: (typeof rows)[number]) => ({ key: row.cui, displayKind: row.displayKind ?? null, displayName: row.displayName ?? null })
  return (
    <CompactRank
      className="mt-3"
      label={t`Primii furnizori ai achizițiilor directe, de la cel mai mare`}
      lines={rankLines({
        rows,
        rankedBy: profile.directSuppliers?.rankedBy ?? 'count',
        keyOf: (row) => row.cui,
        nameOf: (row) => {
          const code = linkedSupplierCode('direct', bucketOf(row))
          const name = supplierRowName('direct', bucketOf(row))
          if (code === null) return name
          return (
            <Link
              to="/procurement/suppliers/$cui"
              params={{ cui: code }}
              search={{ ...(year === null ? {} : { year }), ...language }}
              preload={false}
              className="underline-offset-4 hover:underline"
            >
              {name}
            </Link>
          )
        },
        countOf: directPurchasesCount,
        // The same rule as the name's: a code that is not linked is written in no address.
        moneyOf: (row, money) => (
          <PairPurchasesLink
            search={institutionLinkOf(cui, { tip: 'directe', furnizor: linkedSupplierCode('direct', bucketOf(row)), period: profile.period, dupa: 'inregistrari' })}
            buyer={buyer}
            firm={supplierRowName('direct', bucketOf(row))}
            money={money}
          />
        ),
      })}
    />
  )
}

export function InstitutionContracts({
  profile,
  order,
  onOrder,
}: {
  readonly profile: BuyerProfile
  readonly order: ProcurementProfileAwardOrder
  readonly onOrder: (order: ProcurementProfileAwardOrder) => void
}) {
  const cui = profile.identity.cui
  const totals = useBuyerContractAwardTotals({ cui, ...caWindowOf(profile.period) })
  return (
    // A year before 2018 holds contracts only: its direct purchases are said unpublished, never none.
    <InstitutionBand
      id="contracte"
      title={<Trans>Contractele</Trans>}
      lede={[profile.directPublished ? null : directFromText(), procedureLede(profile)].filter(Boolean).join(' ') || null}
    >
      <PeriodContracts
        side="institution"
        cui={cui}
        period={profile.period}
        money={totals.isError ? 'none' : totals.data ? totals.data.figures : 'pending'}
        procedures={{ rows: profile.procedures, unlisted: profile.proceduresUnlisted }}
        order={order}
        onOrder={onOrder}
        all={institutionLinkOf(cui, { tip: 'contracte', period: profile.period, dupa: 'inregistrari' })}
      />
    </InstitutionBand>
  )
}

/** What the institution is, the page's words, and the source, said once. */
export function AboutBand({ profile }: { readonly profile: BuyerProfile }) {
  const { identity } = profile
  const rate = perResident(profile)
  const facts = [
    identity.entityType ? { term: t`Ce este`, value: buyerKind(identity) } : null,
    profile.county ? { term: t`Județ`, value: countyName(profile.county) } : null,
    identity.address ? { term: t`Sediu`, value: identity.address } : null,
    identity.isTownHall && identity.population ? { term: t`Locuitori (${identity.population.year})`, value: countText(identity.population.value) } : null,
    rate !== null ? { term: t`Achiziții directe pe locuitor`, value: t`${countText(Math.round(rate))} lei` } : null,
  ].filter((fact): fact is NonNullable<typeof fact> => fact !== null)
  return (
    <ReadingBand idPrefix={INSTITUTION_IDS} facts={facts} through={profile.cutoff.direct}>
      {/* The years' chart says the number too, where the period has none (before 2018). */}
      {profile.direct.suppliers !== null || profile.firmsByYear?.length ? <SuppliersNote /> : null}
      {rate !== null ? (
        <p>
          <Trans>Pe locuitor: achizițiile directe împărțite la populația unității administrativ-teritoriale (INS), calculat de Transparenta.eu.</Trans>
        </p>
      ) : null}
    </ReadingBand>
  )
}
