import { useEffect, useId, useMemo, useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { msg, plural, t } from '@lingui/core/macro'
import { useLingui } from '@lingui/react/macro'
import { RuledFrame } from '@/components/landing-skin/ruled-frame'
import { useOptionalAuth } from '@/lib/auth'
import { formatNgoDate, formatNgoNumber, formatNgoShare } from '@/features/ngos/hub/ngo-format'
import { NGO_REGISTRY_SUMMARY } from '@/features/ngos/hub/registry-summary'
import type { NgoRegistrySummary } from '@/features/ngos/hub/registry-summary-types'
import { HubLoadError } from '@/features/statistics/components/hub/hub-chrome'
import { AnswerPanel, AxisTabs, GroupTable, Pending, RegistryFigures, type AnswerAxis } from '../components/registry-answer'
import { CountyViewToggle, RegistryCountyMap, type CountyMapWords, type CountyView } from '../components/registry-county-map'
import { RegistryFilters } from '../components/registry-filters'
import { RegistryHead, StatusNav } from '../components/registry-head'
import { RegistryShell } from '../components/registry-list-page'
import { tallyFromData, type RegistryFigure, type Tally } from '../counts'
import { changeOnto, EMPTY_QUERY, queryOf, TABLE_PAGE, type GroupAxis, type RegistryNotes, type RegistryQuery } from '../model'
import { withView } from '../registry-search'
import { useAddressed } from '../use-addressed'
import { viewOf } from '../view'
import { FinderExport } from './components/finder-export'
import { ActivityFilters, CodeFilter, GroupsFilter, PlaceFilters } from './components/finder-filters'
import { FinderTable } from './components/finder-table'
import { unappliedText, useRefuseFinder } from './finder-access'
import type { FinderCounts, FinderPage } from './finder-api'
import { ACTIVITIES } from './finder-contract'
import { asFinderQuery, EMPTY_FINDER, filtersOf, finderAddress, finderKey, withFilters, type FinderQuery } from './finder-search'
import { activitiesLabel, activityBasis, asksLinked, filterPhrases, finderTitle, groupsText, isEmptyFinder, organizationsText, relationLabel } from './finder-words'
import { deleteOwnList, relationsOf, saveOwnList, useOwnList, type OwnList, type Relation } from './own-list/own-list'
import { OwnListFilter } from './own-list/own-list-filter'
import { selectionOf, useFinderRead } from './use-finder'

/**
 * `/ngos/registry` with the advanced filters: the registry page's own head,
 * status bar, tabs and filter panel, over the finder's list — one row an
 * organisation, counted by the API. Rendered in the browser only, after the
 * API has said that the visitor may use it.
 */

/** The API's counts as the page's tally, so its breakdowns and its map draw them. */
function tallyOf(total: number, counts: FinderCounts, counties: NgoRegistrySummary['counties']): Tally {
  const pairs = (list: FinderCounts['county']) => list.map(({ value, count }) => [value, count] as const)
  const spelling = new Map(counties.map((county) => [county.code, county.source]))
  return tallyFromData({
    capturedAt: null,
    total,
    withCui: 0,
    by: {
      judet: pairs(counts.county).map(([value, count]) => [value === null ? null : (spelling.get(value) ?? value), count] as const),
      forma: pairs(counts.category),
      stare: pairs(counts.status),
      localitate: [],
      an: [],
    },
  })
}

/** The axes the API counts, less those the question fixes; with the neighbours in, the counties are several again. */
function axesOf(query: FinderQuery): readonly GroupAxis[] {
  return [
    ...(query.county === null || query.neighbours ? (['judet'] as const) : []),
    ...(query.category === null ? (['forma'] as const) : []),
    ...(query.status === null ? (['stare'] as const) : []),
  ]
}

/** How active the selection is: its organisations on each level it may hold; one level alone is the count itself. */
function activityFigures(head: FinderPage | null, years: readonly number[], query: FinderQuery): readonly RegistryFigure[] {
  const counts = head?.counts
  const levels = query.activity.length > 0 ? query.activity : ACTIVITIES
  if ((head && !counts) || levels.length === 1) return []
  return levels.map((level) => {
    const count = counts?.activity.find((item) => item.value === level)?.count ?? 0
    const share = head && head.totalCount > 0 ? formatNgoShare(count / head.totalCount) : null
    const basis = activityBasis(level, years, asksLinked(query))
    return { key: level, label: activitiesLabel(level), value: counts ? formatNgoNumber(count) : null, note: share ? `${share}, ${basis}` : basis }
  })
}

function notesOf(head: FinderPage | null, unapplied: boolean): RegistryNotes {
  const snapshot = head?.snapshot
  const captured = snapshot ? formatNgoDate(snapshot.capturedAt.slice(0, 10)) : ''
  return {
    alerts: [
      ...(unapplied ? [unappliedText()] : []),
      ...(snapshot && !snapshot.isCurrent ? [t`Registrul are deja un export mai nou; lista de aici nu îl folosește încă, ci pe cel din ${captured}.`] : []),
      ...(snapshot?.isCurrent && snapshot.refreshOverdue ? [t`Un export nou al registrului întârzie: datele sunt din ${captured}.`] : []),
    ],
    facts: [
      t`Un rând este o organizație. Dacă are mai multe intrări în registru și ele nu se potrivesc, valoarea lipsește.`,
      t`Nivelul de activitate e calculat din starea în registru, din veniturile ultimilor doi ani și din starea la ANAF. Apasă pe nivel pentru fiecare fapt, cu sursa și data lui.`,
      t`Veniturile sunt cele din situațiile financiare depuse, în lei, neajustate cu inflația. Le avem doar pentru organizațiile de care am legat un CIF.`,
    ],
  }
}

export function NgoFinderPage({ search }: { readonly search: Record<string, unknown> }) {
  const navigate = useNavigate({ from: '/ngos/registry/' })
  const counties = NGO_REGISTRY_SUMMARY.counties
  const { query: plain, unread } = queryOf(search, counties)
  const userId = useOptionalAuth()?.user?.id ?? null
  const list = useOwnList(userId)
  const relations = relationsOf(list)
  const { filters, unused } = filtersOf(search, plain.county, relations)
  const query: FinderQuery = { ...plain, ...filters }
  const key = finderKey(query)
  const view = viewOf(search)
  const change = (next: RegistryQuery | FinderQuery) =>
    void navigate({
      search: (previous: Record<string, unknown>) => {
        // „Șterge tot" is the empty question itself: it takes out what was typed just before it too.
        if (next === EMPTY_QUERY || next === EMPTY_FINDER) return finderAddress(previous, EMPTY_FINDER)
        const { query: before } = queryOf(previous, counties)
        const latest: FinderQuery = { ...before, ...filtersOf(previous, before.county, relations).filters }
        return finderAddress(previous, asFinderQuery(changeOnto(latest, query, asFinderQuery(next))))
      },
      resetScroll: false,
    })
  // What the page could not use leaves the address with the first change, a change of view too.
  const onView = (next: Parameters<typeof withView>[1]) =>
    void navigate({ search: (previous: Record<string, unknown>) => withView(withFilters(previous, query), next), replace: true, resetScroll: false })

  const [open, setOpen] = useState(false)
  const [axis, setAxis] = useAddressed<AnswerAxis>(view.axis, '', (next) => onView({ by: next === 'inregistrari' ? undefined : next }))
  const [countyView, setCountyView] = useAddressed<CountyView>(view.countyView, '', (next) => onView({ view: next === 'map' ? 'map' : undefined }))
  // The map draws the whole country: with a county and its neighbours it would show all the others at 0, as if they had none.
  const mapFits = !query.neighbours
  const [asked, setPage] = useAddressed(view.page, key, (next) => onView({ page: next > 1 ? next : undefined }))
  const read = useFinderRead(query, counties, list, asked)
  const refuse = useRefuseFinder()
  const groupsId = useId()
  useEffect(() => {
    if (read.refused) refuse()
  }, [read.refused, refuse])

  const { head, years } = read
  const total = head?.totalCount ?? null
  const page = total ? Math.min(asked, Math.ceil(total / TABLE_PAGE)) : asked
  const phrases = filterPhrases(query)
  const tally = head?.counts && total !== null ? tallyOf(total, head.counts, counties) : null
  const axes = axesOf(query)
  // The tabs stay while a question is read; without the API's counts there are none.
  const tabs = head && !tally ? [] : axes
  const shownAxis = axis !== 'inregistrari' && tabs.includes(axis) ? axis : 'inregistrari'
  const figures = activityFigures(head, years, query)
  // One level alone has no figures to stand under, so the count carries its reason.
  const [level] = query.activity.length === 1 ? query.activity : []
  const unclear = head?.unclearCountyCount ?? 0
  // With another list the question starts afresh: from the first page, and without the labels that are gone.
  const askWith = (next: OwnList | null) => {
    const ids = relationsOf(next).map(({ id }) => id)
    change({ ...query, relation: query.relation.filter(({ id }) => ids.includes(id)) })
  }
  const saveList = (next: OwnList) => {
    const kept = userId !== null && saveOwnList(userId, next)
    if (kept) askWith(next)
    return kept
  }
  const dropList = () => {
    if (userId !== null) deleteOwnList(userId)
    askWith(null)
  }
  // A county picked from the breakdown is that county alone.
  const drill = (next: RegistryQuery) => change(shownAxis === 'judet' ? { ...next, neighbours: false } : next)

  return (
    <RegistryShell>
      <RegistryHead
        query={query}
        counties={counties}
        snapshot={head?.snapshot ?? null}
        notes={notesOf(head, unused || unread.length > 0)}
        extras={phrases.map((phrase) => ({ ...phrase, onRemove: () => change(phrase.next) }))}
        onChange={change}
        onFilters={() => setOpen(true)}
      />
      <StatusNav query={query} counties={counties} title={finderTitle(query, counties)} onChange={change} />
      {read.failed && !head ? null : figures.length > 0 ? <RegistryFigures figures={figures} /> : null}
      <section className="border-b" aria-label={t`Răspunsul`}>
        <RuledFrame className="py-12 sm:py-16">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
            <p className="text-sm" aria-live="polite">
              <span className="text-lg font-semibold tabular-nums">{total === null ? (read.failed ? '' : t`Se citește…`) : organizationsText(total)}</span>
              {level && total !== null ? <span className="block text-muted-foreground">{`${activitiesLabel(level)}: ${activityBasis(level, years, asksLinked(query))}`}</span> : null}
              {head && list ? <ListLine head={head} relations={relations} /> : null}
              {read.marked > 0 ? (
                <span className="block max-w-3xl text-muted-foreground">
                  <span id={groupsId}>{groupsText(read.marked, query.hideGroups)}</span>{' '}
                  <button type="button" aria-describedby={groupsId} onClick={() => change({ ...query, hideGroups: !query.hideGroups })} className="min-h-11 font-medium text-foreground underline underline-offset-4 sm:min-h-0">
                    {query.hideGroups ? t`Arată-le` : t`Ascunde-le`}
                  </button>
                </span>
              ) : null}
              {unclear > 0 ? (
                <span className="block text-muted-foreground">
                  {plural(unclear, {
                    one: 'Încă una se potrivește, dar județul ei din registru e neclar.',
                    few: 'Alte # se potrivesc, dar județul lor din registru e neclar.',
                    other: 'Alte # se potrivesc, dar județul lor din registru e neclar.',
                  })}
                </span>
              ) : null}
            </p>
            <FinderExport
              selection={selectionOf(query, counties, list)}
              // The file is in Romanian, a row without a label too.
              labels={list?.groups.map(({ label }) => label ?? 'în listă')}
              disabled={!total}
              onRefused={refuse}
            />
          </div>
          <AxisTabs tabs={['inregistrari', ...tabs]} axis={shownAxis} off={false} recordsLabel={t`Organizații`} onAxis={setAxis} />
          <AnswerPanel axis={shownAxis}>
            <div className="mt-3">
              {shownAxis === 'judet' && tally && mapFits ? <CountyViewToggle view={countyView} onView={setCountyView} className="mb-3 mt-1" /> : null}
              {read.failed && !head ? (
                <div className="py-6">
                  <HubLoadError onRetry={read.retry} />
                </div>
              ) : head === null ? (
                <Pending rows={10} />
              ) : total === 0 ? (
                <div className="py-6 text-sm text-muted-foreground">
                  <p>{t`Nicio organizație pentru această selecție.`}</p>
                  {isEmptyFinder(query) ? null : (
                    <button type="button" onClick={() => change(EMPTY_FINDER)} className="mt-3 inline-flex min-h-11 items-center border px-3 font-medium text-foreground hover:bg-muted sm:min-h-10">
                      {t`Șterge tot`}
                    </button>
                  )}
                </div>
              ) : shownAxis === 'judet' && tally && mapFits && countyView === 'map' ? (
                <FinderCountyMap key={key} query={query} counties={counties} tally={tally} />
              ) : shownAxis !== 'inregistrari' && tally ? (
                <GroupTable key={`${shownAxis}:${key}`} query={query} counties={counties} tally={tally} axis={shownAxis} countHeading={t`Organizații`} onChange={drill} />
              ) : (
                <>
                  <FinderTable rows={read.rows} relations={relations} total={head.totalCount} years={years} page={page} onPage={setPage} />
                  {read.reading && read.rows.length <= (page - 1) * TABLE_PAGE ? <Pending rows={6} /> : null}
                  {read.failed ? (
                    <div className="mt-3">
                      <HubLoadError onRetry={read.retry} />
                    </div>
                  ) : null}
                </>
              )}
            </div>
          </AnswerPanel>
        </RuledFrame>
      </section>
      <RuledFrame className="py-8">
        <Sources head={head} />
      </RuledFrame>
      <RegistryFilters
        query={query}
        counties={counties}
        count={total === null ? null : organizationsText(total)}
        extra={{
          active: phrases.length,
          group: (
            <>
              <ActivityFilters query={query} years={years} onChange={change} />
              <OwnListFilter query={query} list={list} counts={head?.counts?.relation ?? null} edition={head?.snapshot.id ?? null} onChange={change} onSave={saveList} onDelete={dropList} onRefused={refuse} />
            </>
          ),
          where: <PlaceFilters query={query} onChange={change} />,
          which: (
            <>
              <CodeFilter query={query} onChange={change} />
              <GroupsFilter query={query} onChange={change} />
            </>
          ),
        }}
        onChange={change}
        open={open}
        onOpenChange={setOpen}
      />
    </RegistryShell>
  )
}

/** How many of the selection are on the user's list, by label, and how many it cannot know. */
function ListLine({ head, relations }: { readonly head: FinderPage; readonly relations: readonly Relation[] }) {
  const counts = head.counts?.relation
  const unknown = head.withoutCodeCount
  const labels = relations
    .filter(({ word }) => word !== 'none')
    .map((relation) => `${relationLabel(relation)} ${formatNgoNumber(counts?.find(({ value }) => value === relation.word)?.count ?? 0)}`)
    .join(', ')
  return (
    <>
      {counts ? <span className="block text-muted-foreground">{t`Din lista mea: ${labels}.`}</span> : null}
      {unknown > 0 ? (
        <span className="block text-muted-foreground">
          {plural(unknown, {
            one: 'O organizație de aici nu are încă un CIF legat, deci nu știm dacă e în listă.',
            few: '# organizații de aici nu au încă un CIF legat, deci nu știm dacă sunt în listă.',
            other: '# de organizații de aici nu au încă un CIF legat, deci nu știm dacă sunt în listă.',
          })}
        </span>
      ) : null}
    </>
  )
}

const countyAddress = (previous: Record<string, unknown>, next: RegistryQuery) => finderAddress(previous, asFinderQuery(next))

/** The registry's county map, counting organisations. */
function FinderCountyMap(props: { readonly query: FinderQuery; readonly counties: NgoRegistrySummary['counties']; readonly tally: Tally }) {
  const { i18n } = useLingui()
  const words = useMemo<CountyMapWords>(
    () => ({
      legend: i18n._(msg`Organizații pe județe`),
      unit: i18n._(msg({ message: 'organizații', context: 'căutător ONG' })),
      countUnit: (count) => plural(count, { one: 'organizație', few: 'organizații', other: 'de organizații' }),
      unplaced: (count) =>
        plural(count, {
          one: 'O organizație fără un județ clar nu apare pe hartă.',
          few: '# organizații fără un județ clar nu apar pe hartă.',
          other: '# de organizații fără un județ clar nu apar pe hartă.',
        }),
    }),
    [i18n],
  )
  return <RegistryCountyMap {...props} words={words} addressOf={countyAddress} />
}

/** The three sources the list is made of. */
function Sources({ head }: { readonly head: FinderPage | null }) {
  if (!head) return null
  const captured = formatNgoDate(head.snapshot.capturedAt.slice(0, 10))
  const [last, , first] = head.loadedYears
  return (
    <p className="text-xs leading-relaxed text-muted-foreground">
      {t`Surse: Registrul național ONG al Ministerului Justiției, export din ${captured}`}
      {last && first ? t`; situațiile financiare ${first}–${last}, Ministerul Finanțelor` : ''}
      {t`; starea înregistrării fiscale, ANAF.`}
    </p>
  )
}
