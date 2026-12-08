import { PROTOTYPE_MARKER, TEST_TRACK } from './player.fixtures'
import { ENTRY_LOOKS, EntryRow } from './player.intrare'
import type { EntryLook } from './player.intrare'
import type { PlayerStatus } from './player.model'
import type { PlayerView } from './player.parts'

// The test recording's own figures, so a re-measured length reaches the board too.
const DURATION = TEST_TRACK.durationSeconds
const TITLE = TEST_TRACK.title

const STATES: ReadonlyArray<{ readonly status: PlayerStatus; readonly name: string; readonly position: number }> = [
  { status: 'idle', name: 'Neînceput', position: 0 },
  { status: 'loading', name: 'Se încarcă', position: 42 },
  { status: 'playing', name: 'Redare', position: 42 },
  { status: 'paused', name: 'Pauză', position: 97 },
  { status: 'ended', name: 'Încheiat', position: DURATION },
  { status: 'error', name: 'Eroare', position: 0 },
]

/** The chosen style first; add a line here to see another style's states. */
const STYLES: ReadonlyArray<{ readonly name: string; readonly look: EntryLook }> = [
  { name: 'A3 · Cerc', look: ENTRY_LOOKS.cerc },
]

const noop = () => undefined

function frozen(status: PlayerStatus, position: number): PlayerView {
  return {
    status,
    position,
    duration: DURATION,
    buffered: status === 'idle' || status === 'error' ? 0 : Math.min(position + 40, DURATION),
    rate: 1,
    toggle: noop,
    seek: noop,
    skip: noop,
    setRate: noop,
  }
}

/**
 * Every state of the chosen style, with no audio behind it: a style is
 * judged on the states a listener rarely sees too — buffering (its ring
 * arrives only after 300ms), the end, and a recording that will not load. The
 * live error state is one URL away: `?audio=eroare`. Hover a timeline to see
 * how its knob and the time under the pointer behave.
 */
export function PlayerStari() {
  return (
    <div className="space-y-10 p-6 sm:p-8" data-dev-marker={PROTOTYPE_MARKER}>
      {STYLES.map(({ name, look }) => (
        <section key={name} aria-label={name} className="max-w-3xl">
          <h2 className="text-sm font-semibold">{name}</h2>
          <dl className="mt-2">
            {STATES.map(({ status, name: stateName, position }) => (
              <div key={stateName} className="grid items-center sm:grid-cols-[8rem_minmax(0,1fr)] sm:gap-4">
                {/* On a phone the state's name sits above its row, which keeps the player's full width. */}
                <dt className="pt-3 text-xs text-muted-foreground sm:pt-0">{stateName}</dt>
                <dd className="-mt-px">
                  <EntryRow view={frozen(status, position)} title={TITLE} look={look} />
                </dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
    </div>
  )
}
