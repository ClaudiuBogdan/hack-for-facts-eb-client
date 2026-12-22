import { getRouteApi, useHydrated } from '@tanstack/react-router'
import { STUDY_DISPLAY, STUDY_ARTICLE_LAYOUT as layout } from '@/features/studies/components/study-theme'
import { Shell } from './layout'
import { count, territory, randomPlace } from './local-game/territory'
import { Challenge } from './local-game/challenge'
import { PlacePicker } from './local-game/place-picker'

const route = getRouteApi('/studii/$slug/play')

export function Local() {
  const { loc } = route.useSearch()
  const navigate = route.useNavigate()
  const hydrated = useHydrated()
  const id = String(loc ?? 'romania')
  function select(next: string) {
    const loc = next === 'romania' ? undefined : /^\d+$/.test(next) ? Number(next) : next
    void navigate({ search: (previous) => ({ ...previous, loc }), resetScroll: false }).then(() => {
      document.getElementById('find-local')?.scrollIntoView({ block: 'start' })
    })
  }
  const onRandom = () => select(randomPlace(id))
  const area = territory(id)
  const { choice, metro, country, name } = area
  return (
    <Shell page="play">
      <main className={layout.page + ' pt-4 @4xl/article:pt-10'}>
        <div
          className="mb-4 flex scroll-mt-20 flex-col gap-3 @4xl/article:mb-8 @4xl/article:flex-row @4xl/article:items-center @4xl/article:justify-between"
          id="find-local"
        >
          <div className="min-w-0">
            <h1
              className={
                STUDY_DISPLAY +
                ' text-[clamp(1.9rem,3.8cqw,3.25rem)] leading-[1.1] font-bold tracking-[-0.035em] text-balance [overflow-wrap:anywhere]'
              }
            >
              Cât de bine cunoști{' '}
              <span className="text-primary">
                {area.county && name !== 'București' ? 'județul ' + area.county : metro ? 'teritoriul metropolitan ' + metro.name : name}?
              </span>
            </h1>
            {choice && (
              <p className="mt-1 text-sm text-muted-foreground">
                {choice.kind} · {choice.county}
              </p>
            )}
          </div>
          {hydrated && <PlacePicker onSelect={select} onRandom={onRandom} />}
        </div>
        {id && id !== 'romania' && country && (
          <p role="alert" className="mb-3 text-sm font-medium text-muted-foreground">
            Selecția nu există în această ediție. Afișăm datele naționale.
          </p>
        )}
        {hydrated ? <Challenge key={id} area={area} onRandom={onRandom} /> : (
          <section className="max-w-prose space-y-4 py-8">
            <h2 className="text-xl font-semibold">{name}</h2>
            <p>La recensământul din 2021, populația rezidentă era de {count(area.data.p21)} de persoane.</p>
            <p>Cu JavaScript poți alege altă localitate și răspunde la întrebările despre populație, locuințe și muncă.</p>
          </section>
        )}
      </main>
    </Shell>
  )
}
