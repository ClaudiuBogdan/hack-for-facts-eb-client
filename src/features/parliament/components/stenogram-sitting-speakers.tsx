import { useState } from 'react'
import { plural, t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { Check } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import type { StenogramSittingModel } from '../hooks/use-stenogram-sitting'
import { byTurns, foldRomanian, type SittingSpeaker } from '../lib/stenogram-sitting-model'

/**
 * „Cine a vorbit" beside the transcript (owner, 10 Dec 2026, variant A): the chairs apart, then the speakers, most
 * turns first, each with today's group and the number of turns. The panel IS the speaker filter: a checked name
 * narrows the reading to that speaker's turns (`vorbitori`), several at once. On a phone it stands above the text
 * and shows five names until it is opened. Nothing above the list moves when a name is checked.
 */

/** The panel's title: the aside beside the text is named by it. */
export const SPEAKERS_TITLE_ID = 'stenogram-sitting-speakers-title'

const QUIET_NOTE = 'mt-2 text-xs leading-relaxed text-muted-foreground'
const SHOWN_FIRST = 8
const SHOWN_ON_PHONE = 5

function turnsLabel(count: number): string {
  return plural(count, { one: '# luare de cuvânt', few: '# luări de cuvânt', other: '# de luări de cuvânt' })
}

function speakersLabel(count: number): string {
  return plural(count, { one: '# vorbitor', few: '# vorbitori', other: '# de vorbitori' })
}

function SpeakerRow({ model, speaker, max }: { readonly model: StenogramSittingModel; readonly speaker: SittingSpeaker; readonly max: number }) {
  const on = model.isSpeakerOn(speaker)
  const width = `${String(Math.max(4, Math.round((speaker.count / Math.max(max, 1)) * 100)))}%`
  const group = speaker.mandateKey ? model.day.groupOf.get(speaker.mandateKey) : undefined
  const detail = group ?? (speaker.guest ? t`invitat` : undefined)
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={() => model.toggleSpeaker(speaker)}
      className="group relative grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 px-1 py-1.5 text-left transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <span aria-hidden="true" className={cn('absolute inset-y-1 left-0', on ? 'bg-foreground/15' : 'bg-foreground/[0.06]')} style={{ width }} />
      <span className="relative flex min-w-0 items-center gap-1.5">
        <span aria-hidden="true" className={cn('flex size-4 shrink-0 items-center justify-center rounded-[3px] border', on ? 'border-foreground bg-foreground text-background' : 'border-border')}>
          {on ? <Check className="size-3" /> : null}
        </span>
        <span className="min-w-0">
          <span className="block truncate text-sm font-medium text-foreground">{speaker.name}</span>
          {/* The group line keeps its room while the roster is read, so the list does not move when it arrives. */}
          <span className="block min-h-4 truncate text-xs leading-4 text-muted-foreground">{detail ?? (model.day.groupsPending && speaker.mandateKey ? ' ' : null)}</span>
        </span>
      </span>
      <span className="relative text-sm font-semibold tabular-nums text-foreground">
        {speaker.count}
        <span className="sr-only"> {turnsLabel(speaker.count)}</span>
      </span>
    </button>
  )
}

export function StenogramSittingSpeakers({ model }: { readonly model: StenogramSittingModel }) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const chairs = model.chairs
  const others = model.speakers.filter((speaker) => !speaker.chair).sort(byTurns)
  const max = Math.max(1, ...model.speakers.map((speaker) => speaker.count))
  const folded = foldRomanian(query.trim())
  const matching = folded ? others.filter((speaker) => speaker.names.some((name) => foldRomanian(name).includes(folded))) : others
  const shown = open || folded ? matching : matching.slice(0, SHOWN_FIRST)
  const anyGroup = model.speakers.some((speaker) => speaker.mandateKey && model.day.groupOf.has(speaker.mandateKey))

  if (model.speakers.length === 0) return null
  return (
    <div>
      <h2 id={SPEAKERS_TITLE_ID} className="text-base font-semibold text-foreground">
        {t`Cine a vorbit`}
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        {speakersLabel(model.speakers.length)}, {turnsLabel(model.totalContributions)}. {t`Bifează un nume ca să citești doar intervențiile lui.`}
      </p>

      {/* Always in place, shown only under a filter: the first tick must not push the list down. */}
      <button
        type="button"
        onClick={model.clearSpeakers}
        tabIndex={model.filterActive ? undefined : -1}
        aria-hidden={model.filterActive ? undefined : true}
        className={cn('mt-3 inline-flex min-h-9 items-center rounded-sm border px-3 text-sm font-medium text-foreground transition-colors hover:bg-muted', !model.filterActive && 'invisible')}
      >
        <Trans>Arată toată ședința</Trans>
      </button>

      {chairs.length > 0 ? (
        <>
          <h3 className="mt-3 text-xs font-medium text-muted-foreground">{t`Au condus ședința`}</h3>
          <ul className="mt-1">
            {chairs.map((speaker) => (
              <li key={speaker.key}>
                <SpeakerRow model={model} speaker={speaker} max={max} />
              </li>
            ))}
          </ul>
        </>
      ) : null}

      <h3 className="mt-4 text-xs font-medium text-muted-foreground">{chairs.length > 0 ? t`Au luat cuvântul` : t`Vorbitori`}</h3>
      {others.length > 15 && open ? (
        <Input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t`Caută un nume`}
          aria-label={t`Caută un vorbitor`}
          className="mt-2 h-9 text-base sm:text-sm"
        />
      ) : null}
      <ul className="mt-1">
        {shown.map((speaker, index) => (
          // Collapsed, a phone shows five; the rest of the first eight from `sm`.
          <li key={speaker.key} className={cn(!open && !folded && index >= SHOWN_ON_PHONE && 'max-sm:hidden')}>
            <SpeakerRow model={model} speaker={speaker} max={max} />
          </li>
        ))}
      </ul>
      {folded && matching.length === 0 ? <p className={QUIET_NOTE}>{t`Niciun vorbitor cu acest nume.`}</p> : null}
      {others.length > SHOWN_ON_PHONE ? (
        <button
          type="button"
          aria-expanded={open}
          onClick={() => {
            // Closing hides the search box, so its words stop narrowing the list too.
            if (open) setQuery('')
            setOpen(!open)
          }}
          className={cn('mt-1 inline-flex min-h-9 items-center text-sm font-medium text-foreground underline-offset-4 hover:underline', !open && others.length <= SHOWN_FIRST && 'sm:hidden')}
        >
          {open ? t`Mai puțini` : t`Toți vorbitorii`}
        </button>
      ) : null}

      <p className={QUIET_NOTE}>
        {chairs.length > 0 ? t`„Au condus": numiți în nota stenogramei despre conducerea ședinței.` : null}{' '}
        {anyGroup ? t`Grupul este cel de azi al mandatului, nu neapărat cel din ziua ședinței.` : model.day.groupsPending || model.day.groupsError ? null : t`Fără grupuri: citim doar membrii legislaturii curente.`}{' '}
        {t`Bara: luările de cuvânt, față de cel mai activ vorbitor.`}
      </p>
    </div>
  )
}
