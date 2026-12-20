import { useRef, useState } from 'react'
import { Autocomplete } from '@base-ui/react/autocomplete'
import { ArrowRight, Dice5, Search, X } from 'lucide-react'
import { Dialog, DialogClose, DialogTitle, DialogContent, DialogTrigger } from '@/components/ui/dialog'
import { useIsMobile } from '@/hooks/use-mobile'
import { useKeyboardRoom } from '@/lib/hooks/use-keyboard-room'
import { highlightSegments } from '@/features/landing/lib/search-highlight'
import { Button } from '@/components/ui/button'
import { PlaceIcon } from './place-icon'
import { norm } from '../normalize'
import { index, places } from './territory'

const suggestions = ['romania', 'judet-cluj', '179132', '57706', 'judet-iasi', '1017']
const locations = [
  { id: 'romania', name: 'România', kind: 'Toată țara', county: '' },
  ...index.filter((item) => item.id !== 'judet-bucuresti'),
  ...places
    .filter((x) => x.metro.includes(x.id))
    .map((x) => ({
      id: 'zona-' + x.id,
      name: x.name,
      kind: 'Teritoriu metropolitan',
      county: '',
    })),
].map(({ id, name, kind, county }) => {
  const detail = kind[0].toUpperCase() + kind.slice(1) + (county ? ' · ' + county : '')
  return { id, name, kind, detail, key: norm(name), search: norm(name + ' ' + detail + ' ' + id) }
})
type Place = (typeof locations)[number]
function suggest(term: string) {
  const q = norm(term)
  if (!q) return suggestions.map((id) => locations.find((x) => x.id === id)!)
  const words = q.split(/[\s,-]+/).filter(Boolean)
  const rank = (item: Place) => (item.id === q || item.key === q ? 0 : item.search.startsWith(q) ? 1 : 2)
  return locations
    .filter((item) => words.every((word) => item.search.includes(word)))
    .sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name, 'ro'))
    .slice(0, 30)
}

type SelectPlace = (id: string) => void

const searchLabel = 'Caută o localitate sau un județ'

function Highlight({ text, query }: { readonly text: string; readonly query: string }) {
  return highlightSegments(text, query).map(({ text: part, match }, i) =>
    match ? (
      <mark key={i} className="rounded-sm bg-primary/15 text-inherit">
        {part}
      </mark>
    ) : (
      part
    ),
  )
}

function PlaceSearch({ close, onSelect }: { readonly close?: () => void; readonly onSelect: SelectPlace }) {
  const mobile = !!close
  const [open, setOpen] = useState(false)
  const [term, setTerm] = useState('')
  const field = useRef<HTMLDivElement>(null)
  const { room } = useKeyboardRoom({ fieldRef: field, gap: 12 })
  const matches = mobile || open ? suggest(term) : []
  function choose(place: Place) {
    setTerm('')
    setOpen(false)
    close?.()
    onSelect(place.id)
  }
  const results = (
    <Autocomplete.List
      aria-label="Locuri"
      style={mobile && room !== null ? { maxHeight: room } : undefined}
      className="min-h-0 overflow-y-auto overscroll-contain p-1.5"
    >
      {matches.length === 0 && (
        <p role="status" className="px-4 py-6 text-center text-sm text-muted-foreground">
          <strong className="mb-1 block text-foreground">Nu am găsit locul.</strong>Pentru un sat, caută comuna de care aparține.
        </p>
      )}
      <Autocomplete.Collection>
        {(place: Place) => {
          return (
            <Autocomplete.Item
              key={place.id}
              value={place}
              onClick={() => choose(place)}
              className="group flex cursor-pointer items-center gap-3 rounded-lg px-2.5 py-2 text-left outline-hidden select-none data-highlighted:bg-primary/10 data-highlighted:text-primary"
            >
              <PlaceIcon kind={place.kind} />
              <span className="min-w-0 flex-1">
                <span className="block text-[0.975rem] leading-5 font-semibold [overflow-wrap:anywhere]">
                  <Highlight text={place.name} query={term} />
                </span>
                <span className="mt-0.5 block text-xs text-muted-foreground">
                  <Highlight text={place.detail} query={term} />
                  {/\d/.test(term) && /^\d+$/.test(place.id) && ' · ' + place.id}
                </span>
              </span>
              <ArrowRight aria-hidden className="size-4 shrink-0 text-muted-foreground/60 group-data-highlighted:text-primary" />
            </Autocomplete.Item>
          )
        }}
      </Autocomplete.Collection>
    </Autocomplete.List>
  )
  return (
    <Autocomplete.Root
      items={matches}
      filter={null}
      itemToStringValue={(place: Place) => place.name}
      autoHighlight
      inline={mobile}
      open={mobile || open}
      onOpenChange={setOpen}
      value={term}
      onValueChange={(value, details) => {
        if (details.reason !== 'item-press') setTerm(value)
      }}
    >
      <Autocomplete.InputGroup
        ref={field}
        className={
          mobile
            ? 'flex h-14 shrink-0 items-center gap-2 border-b px-3'
            : 'flex h-12 min-w-0 flex-1 items-center gap-2 rounded-xl border-2 border-input bg-card px-3 transition-colors hover:border-foreground/30 focus-within:border-foreground/60 data-popup-open:border-foreground/60 data-popup-open:shadow-lg data-[popup-side=bottom]:rounded-b-none data-[popup-side=top]:rounded-t-none'
        }
      >
        <Search className="size-[18px] shrink-0 text-muted-foreground" />
        <Autocomplete.Input
          aria-label={searchLabel}
          placeholder={mobile ? 'Localitate sau județ' : open ? 'Localitate, județ sau cod SIRUTA' : searchLabel}
          className="h-full min-w-0 flex-1 bg-transparent text-base outline-hidden placeholder:text-muted-foreground"
          onFocus={() => setOpen(true)}
        />
        <Autocomplete.Clear aria-label="Șterge căutarea" className="grid size-8 shrink-0 place-items-center rounded-lg hover:bg-muted">
          <X className="size-4" />
        </Autocomplete.Clear>
        {mobile && (
          <DialogClose aria-label="Închide căutarea" className="h-10 shrink-0 pl-1 text-sm font-medium text-primary">
            Închide
          </DialogClose>
        )}
      </Autocomplete.InputGroup>
      {mobile ? (
        results
      ) : (
        <Autocomplete.Portal>
          <Autocomplete.Positioner align="end" className="z-50">
            <Autocomplete.Popup className="flex max-h-[min(27rem,var(--available-height))] w-[var(--anchor-width)] max-w-[var(--available-width)] flex-col overflow-hidden rounded-xl border-2 border-foreground/60 bg-card text-card-foreground shadow-xl data-[side=bottom]:rounded-t-none data-[side=bottom]:border-t-0 data-[side=top]:rounded-b-none data-[side=top]:border-b-0">
              {results}
            </Autocomplete.Popup>
          </Autocomplete.Positioner>
        </Autocomplete.Portal>
      )}
    </Autocomplete.Root>
  )
}

export function PlacePicker({ onSelect, onRandom }: { readonly onSelect: SelectPlace; readonly onRandom: () => void }) {
  const mobile = useIsMobile()
  const [open, setOpen] = useState(false)
  return (
    <div className="flex min-w-0 items-center gap-2 @4xl/article:w-[25rem] @4xl/article:shrink-0">
      {mobile ? (
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button
              variant="outline"
              aria-label={searchLabel}
              className="h-11 min-w-0 flex-1 justify-start gap-2 rounded-xl border-2 px-3 text-sm text-muted-foreground @sm/article:h-12 @sm/article:px-4 @sm/article:text-base"
            >
              <Search className="size-5" />
              <span className="@[22rem]/article:hidden">Caută un loc</span>
              <span className="hidden @[22rem]/article:inline">{searchLabel}</span>
            </Button>
          </DialogTrigger>
          <DialogContent
            hideCloseButton
            aria-describedby={undefined}
            className="top-[max(0.75rem,env(safe-area-inset-top))] flex max-h-[calc(100dvh-2rem)] w-[calc(100%-1.5rem)] translate-y-0 flex-col gap-0 overflow-hidden rounded-2xl p-0"
          >
            <DialogTitle className="sr-only">Alege locul pentru joc</DialogTitle>
            <PlaceSearch onSelect={onSelect} close={() => setOpen(false)} />
          </DialogContent>
        </Dialog>
      ) : (
        <PlaceSearch onSelect={onSelect} />
      )}
      <Button
        variant="outline"
        size="icon"
        className="size-11 shrink-0 rounded-xl border-2 @sm/article:size-12"
        title="Alege la întâmplare"
        aria-label="Alege la întâmplare"
        onClick={onRandom}
      >
        <Dice5 className="size-5" />
      </Button>
    </div>
  )
}
