import { useCountyShapes } from '@/features/statistics/hooks/use-county-shapes'
import { useMemo, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { useInView } from 'react-intersection-observer'
import { IndicatorToggle } from '@/components/landing-skin/indicator-toggle'
import { HomeBand } from '@/features/procurement/components/home/home-section-nav'
import { HubSectionHead } from '@/features/statistics/components/hub/hub-chrome'
import { ElectionCountyOverview } from '../../analytics/components/election-county-overview'
import { MapLegend, MapTable } from '../../analytics/components/harta-maps'
import { useCountyTurnout, useLocalMandates, useMapCounties, usePresident2025 } from '../../analytics/hooks/use-elections-analytics'
import { useAnalyticsFormat } from '../../analytics/lib/analytics-format'
import type { LocalMandates } from '../../analytics/lib/mandates'
import { analyticsSearch } from '../lib/front-door'
import { linesMap, mayorsMap, presidentMap, turnoutMap, type FrontMap, type MapMode } from '../lib/front-door-map'
import { BandMore, BandPending } from './front-door-parts'

const NEAR = '800px 0px'

/**
 * The page's one map (owner, 28 November 2026): the mayoralties of 2024, the president's runoff, its turnout and the
 * European election of 2024, county by county; buttons switch the data, the map and its legend stay. The shapes and
 * each dataset are read when the band comes near, and each tab reads only its own data.
 */
export function MapBand({ initialMandates }: { readonly initialMandates?: LocalMandates }) {
  const { pct } = useAnalyticsFormat()
  const [mode, setMode] = useState<MapMode>('primarii')
  const { ref, inView } = useInView({ rootMargin: NEAR, triggerOnce: true })
  const geometry = useCountyShapes({ enabled: inView })
  const mandates = useLocalMandates(initialMandates, inView && mode === 'primarii')
  const president = usePresident2025(inView && mode === 'presedinte')
  const turnout = useCountyTurnout(inView && mode === 'prezenta')
  const european = useMapCounties(inView && mode === 'europarlamentare' ? 'eu2024' : undefined)

  const read = { primarii: mandates, presedinte: president, prezenta: turnout, europarlamentare: european }[mode]
  const map = useMemo((): FrontMap | null => {
    switch (mode) {
      case 'primarii': return mandates.data ? mayorsMap(mandates.data.counties) : null
      case 'presedinte': return president.data ? presidentMap(president.data.counties, pct) : null
      case 'prezenta': return turnout.data ? turnoutMap(turnout.data.days['p2025b']?.rates ?? [], pct) : null
      case 'europarlamentare': return european.data ? linesMap(european.data.counties, pct) : null
    }
  }, [mode, mandates.data, president.data, turnout.data, european.data, pct])

  const caption = {
    primarii:
      t`Partidul cu cele mai multe mandate de primar în fiecare județ, la alegerile locale din 9 iunie 2024.` +
      (mandates.data?.counties.some((county) => county.code === 'B' && county.mayors !== null) ? ' ' + t`În București sunt numărați primarii de sector.` : ''),
    presedinte: t`Cine a avut cele mai multe voturi în fiecare județ, în turul 2 al prezidențialelor din 18 mai 2025. Fără voturile din străinătate.`,
    prezenta: t`Prezența în fiecare județ, în turul 2 al prezidențialelor din 18 mai 2025, calculată din cifrele oficiale. Cinci trepte egale între cel mai mic și cel mai mare județ.`,
    europarlamentare: t`Lista cu cele mai multe voturi în fiecare județ, la europarlamentarele din 9 iunie 2024. Fără voturile din străinătate.`,
  }[mode]
  const failed = read.isError || geometry.isError

  return (
    <HomeBand id="harta" labelledBy="alegeri-harta-titlu">
      <div ref={ref}>
        <HubSectionHead
          titleId="alegeri-harta-titlu"
          title={t`Harta, pe județe`}
          lede={t`Primăriile, președintele, prezența și europarlamentarele, județ cu județ. Treci cu mouse-ul peste un județ pentru cifrele lui.`}
          aside={
            <BandMore link={(className, children) => <Link to="/alegeri/analize" search={analyticsSearch('harta', 'putere') as never} className={className}>{children}</Link>}>
              {t`Harta, pe localități`}
            </BandMore>
          }
        />
        <div className="mt-10 grid grid-cols-1 gap-8 lg:grid-cols-12">
          <div className="lg:col-span-12">
            <IndicatorToggle<MapMode>
              className="grid-flow-row grid-cols-2 sm:w-fit"
              label={t`Ce arată harta`}
              value={mode}
              onChange={setMode}
              options={[
                { key: 'primarii', label: t`Primăriile, 2024` },
                { key: 'presedinte', label: t`Președintele` },
                { key: 'prezenta', label: t`Prezența` },
                { key: 'europarlamentare', label: t`Europarlamentare` },
              ]}
            />
          </div>
          <div className="min-w-0 lg:col-span-8" data-testid="alegeri-harta">
            {failed ? (
              <p className="text-sm text-muted-foreground">{t`Nu am putut citi harta. Reîncearcă peste câteva secunde.`}</p>
            ) : map && geometry.data ? (
              <ElectionCountyOverview key={mode} geometry={geometry.data} cells={map.cells} label={caption} />
            ) : (
              <BandPending className="mt-0 aspect-[3/2] w-full">{t`Aici apare harta județelor pentru datele alese mai sus.`}</BandPending>
            )}
          </div>
          <div className="min-w-0 space-y-4 lg:col-span-4">
            <p className="text-sm leading-relaxed text-muted-foreground">{caption}</p>
            {map ? <MapLegend steps={map.legend} extra={[t`conturat: nu e în date`]} /> : null}
          </div>
        </div>
        {map ? (
          <MapTable
            summary={t`Tabelul hărții`}
            caption={caption}
            columns={map.columns}
            rows={map.rows}
          />
        ) : null}
      </div>
    </HomeBand>
  )
}
