import { useNavigate, useSearch } from '@tanstack/react-router'
import { MonoLabel } from '@/components/landing-skin/mono-label'
import { RuledFrame } from '@/components/landing-skin/ruled-frame'

/** Literal marker. `yarn build:validate` fails if this reaches `.output/`. */
export const PROTOTYPE_MARKER = 'TRANSPARENTA_PROTOTYPE_MUST_NOT_SHIP'

/** The sample a prototype shows (`&c=<key>`), its first one by default. */
export function useSample<K extends string>(samples: Readonly<Record<K, unknown>>): K {
  const search = useSearch({ strict: false }) as { readonly c?: unknown }
  return typeof search.c === 'string' && search.c in samples ? (search.c as K) : (Object.keys(samples)[0] as K)
}

/** The prototype's own chrome: which real record it shows. */
export function SamplePicker({ title, samples, value }: { readonly title: string; readonly samples: Readonly<Record<string, { readonly label: string }>>; readonly value: string }) {
  const navigate = useNavigate()
  return (
    <div className="border-b bg-muted/40">
      <RuledFrame className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3">
        <MonoLabel className="text-muted-foreground">{title}</MonoLabel>
        <select aria-label={title} value={value} onChange={(event) => void navigate({ to: '.', search: (previous: Record<string, unknown>) => ({ ...previous, c: event.target.value }) })} className="h-9 max-w-full rounded-sm border bg-background px-2 text-sm">
          {Object.entries(samples).map(([key, sample]) => (
            <option key={key} value={key}>
              {sample.label}
            </option>
          ))}
        </select>
      </RuledFrame>
    </div>
  )
}
