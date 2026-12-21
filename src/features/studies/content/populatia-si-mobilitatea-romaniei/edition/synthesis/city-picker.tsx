import { useState } from 'react'
import { useIsMobile } from '@/hooks/use-mobile'
import { Autocomplete } from '@base-ui/react/autocomplete'
import { ChevronDown, Search, X } from 'lucide-react'
import { signed, trend } from '../../findings/national-values'
import { norm } from '../normalize'
import type data from './data.json'
import { PALETTE } from './theme'

type City = (typeof data.metro)[number]

const searchKey = (name: string) => norm(name).replace(/[- ]+/g, ' ')

function matchingCities(cities: readonly City[], term: string) {
  const starts: City[] = []
  const contains: City[] = []
  for (const city of cities) {
    const key = searchKey(city.name)
    if (key === term) starts.unshift(city)
    else if (key.startsWith(term)) starts.push(city)
    else if (key.includes(term)) contains.push(city)
  }
  return starts.concat(contains)
}

export function CityPicker({ cities, select }: { readonly cities: readonly City[]; readonly select: (city: City) => void }) {
  const mobile = useIsMobile()
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const term = searchKey(query)
  const matching = term ? matchingCities(cities, term) : cities
  return (
    <Autocomplete.Root
      items={matching}
      itemToStringValue={(city: City) => city.name}
      filter={null}
      value={query}
      open={open}
      autoHighlight
      onOpenChange={(next) => {
        setOpen(next)
        if (!next) setQuery('')
      }}
      onValueChange={(v, event) => {
        if (event.reason !== 'item-press') setQuery(v)
      }}
    >
      <Autocomplete.InputGroup className="mb-3.5 @min-[761px]/edition:my-4 flex min-h-11 items-center gap-2 rounded-lg border border-input bg-card px-3 text-muted-foreground focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/10">
        <Search aria-hidden className="size-4 shrink-0" />
        <Autocomplete.Input
          aria-label="Caută un centru metropolitan"
          placeholder="Caută orașul central"
          onFocus={() => setOpen(true)}
          className="h-11 min-w-0 flex-1 bg-transparent text-base text-foreground placeholder:text-muted-foreground focus-visible:!outline-none"
        />
        {query ? (
          <Autocomplete.Clear aria-label="Șterge căutarea" className="grid size-8 place-items-center rounded hover:bg-muted">
            <X className="size-4" />
          </Autocomplete.Clear>
        ) : (
          <Autocomplete.Trigger aria-label="Lista orașelor" className="grid size-8 place-items-center rounded hover:bg-muted">
            <ChevronDown className={open ? 'size-4 rotate-180' : 'size-4'} />
          </Autocomplete.Trigger>
        )}
      </Autocomplete.InputGroup>
      <Autocomplete.Portal>
        <Autocomplete.Positioner
          sideOffset={5}
          collisionPadding={{
            top: 64,
            bottom: mobile ? 88 : 12,
            left: 8,
            right: 8,
          }}
          align="start"
          className="z-50"
        >
          <Autocomplete.Popup
            className={
              PALETTE +
              ' flex max-h-[min(21rem,var(--available-height))] w-[var(--anchor-width)] max-w-[var(--available-width)] flex-col overflow-hidden rounded-lg border bg-popover text-popover-foreground shadow-md'
            }
          >
            {matching.length > 0 && (
              <div aria-hidden className="flex justify-between gap-2 border-b px-4 py-2 text-xs font-medium text-muted-foreground">
                <span>Oraș central</span>
                <span>Variație totală · persoane</span>
              </div>
            )}
            <Autocomplete.List aria-label="Teritorii metropolitane" className="min-h-0 overflow-y-auto overscroll-contain p-1">
              {!matching.length && (
                <p role="status" className="px-3 py-4 text-sm text-muted-foreground">
                  Niciun rezultat. Caută numele orașului central, cu sau fără diacritice.
                </p>
              )}
              <Autocomplete.Collection>
                {(city: City) => (
                  <Autocomplete.Item
                    key={city.id}
                    value={city}
                    onClick={() => {
                      select(city)
                      setQuery('')
                      setOpen(false)
                    }}
                    className="flex min-h-11 cursor-pointer items-center justify-between gap-2 rounded-md px-3 py-2 text-[15px] outline-hidden select-none data-highlighted:bg-primary/10 data-highlighted:text-primary"
                  >
                    <span className="font-medium">{city.name}</span>
                    <span data-trend={trend(city.dc + city.dr)} className="text-sm tabular-nums">
                      {signed(city.dc + city.dr)}
                    </span>
                  </Autocomplete.Item>
                )}
              </Autocomplete.Collection>
            </Autocomplete.List>
          </Autocomplete.Popup>
        </Autocomplete.Positioner>
      </Autocomplete.Portal>
    </Autocomplete.Root>
  )
}
