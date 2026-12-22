import { useEffect, useId, useRef, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { i18n } from '@lingui/core'
import { t } from '@lingui/core/macro'
import { Landmark, Layers3, Search, X } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { allLines, pairs } from './api/proposal'
import { matches, label } from './names'
import { lineLink, PATH, useBase, baseParam } from './navigation'
import { amount, reference } from './numbers'
import { Delta } from './shared'

export function BudgetSearch() {
  const id = useId()
  const input = useRef<HTMLInputElement>(null)
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [chosen, setChosen] = useState(0)
  const base = useBase()
  const results = query.trim()
    ? allLines.filter((line) => matches(line, query))
    : allLines.filter((line) => ['d65', 'i25', 'd60', 'i18', 'd66', 'i26'].includes(line.id))
  const items = results.slice(0, 10)
  const active = items[chosen]
  // Show one actual shared allocation only when these are the two complete results.
  const common =
    results.length === 2 ? pairs.find((pair) => results.includes(pair.left) && results.includes(pair.right))?.valuesRon.draft27 : null
  const close = () => {
    setOpen(false)
    setChosen(0)
  }

  useEffect(() => {
    const focusSearch = (event: KeyboardEvent) => {
      if (event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey || event.defaultPrevented) return
      if (event.target instanceof Element && event.target.closest('input,textarea,select,[contenteditable=true],[role=dialog]')) return
      event.preventDefault()
      input.current?.focus()
      setOpen(true)
    }
    window.addEventListener('keydown', focusSearch)
    return () => window.removeEventListener('keydown', focusSearch)
  }, [])

  return (
    <form
      action={PATH + '#tabel'}
      method="get"
      onSubmit={(event) => event.preventDefault()}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) close()
      }}
      className="paper-finder"
      role="search"
      aria-label={t`Caută în proiect`}
    >
      {i18n.locale === 'en' && <input type="hidden" name="lang" value="en" />}
      {baseParam(base) && <input type="hidden" name="baza" value={baseParam(base)} />}
      <Search
        aria-hidden="true"
        className="pointer-events-none absolute left-3.5 top-1/2 size-[18px] -translate-y-1/2 text-foreground/60"
      />
      <Input
        ref={input}
        name="q"
        value={query}
        type="text"
        enterKeyHint="search"
        role="combobox"
        aria-controls={open ? id : undefined}
        aria-expanded={open}
        aria-activedescendant={open && active ? id + active.id : undefined}
        aria-autocomplete="list"
        aria-label={t`Caută un domeniu sau o instituție`}
        autoComplete="off"
        maxLength={80}
        placeholder={t`Caută școli, armată, Senat…`}
        onFocus={() => setOpen(true)}
        onClick={() => setOpen(true)}
        onChange={(event) => {
          setOpen(true)
          setChosen(0)
          setQuery(event.currentTarget.value)
        }}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            event.preventDefault()
            close()
            input.current?.blur()
          }
          if (event.key === 'Enter' && open && active && !event.nativeEvent.isComposing) {
            event.preventDefault()
            document.getElementById(id + active.id)?.click()
          }
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault()
            setOpen(true)
            const next = items.length ? (chosen + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length : 0
            setChosen(next)
            if (items[next]) document.getElementById(id + items[next].id)?.scrollIntoView({ block: 'nearest' })
          }
        }}
        className="h-12 rounded-xl border-foreground/15 bg-background py-2 pl-10 pr-10 shadow-none placeholder:text-foreground/55 focus-visible:ring-2"
      />
      {query ? (
        <Button
          type="button"
          aria-label={t`Șterge căutarea`}
          variant="ghost"
          size="icon"
          className="absolute right-1 top-1 h-10 w-10"
          onClick={() => {
            setQuery('')
            setChosen(0)
            input.current?.focus()
          }}
        >
          <X />
        </Button>
      ) : (
        <kbd
          aria-hidden="true"
          className="pointer-events-none absolute right-3 top-3 hidden size-6 rounded-md border text-center font-sans text-sm leading-5 text-foreground/60 sm:block"
        >
          /
        </kbd>
      )}
      {open && (
        <div className="paper-results absolute right-0 top-full z-40 mt-1.5 w-full overflow-hidden rounded-xl border bg-popover text-popover-foreground shadow-xl sm:w-[min(438px,85vw)]">
          <div role="status" className="border-b bg-muted/50 px-3 py-2.5 text-xs font-medium">
            {items.length ? (
              <>
                {common ? <span className="mb-1 block font-semibold">{t`${amount(common)} apar în ambele rezultate.`}</span> : null}
                {query.trim() ? t`Rezultate` : t`Exemple`} · {t`Variație față de`} {reference(base).toLowerCase()}
              </>
            ) : (
              t`Niciun rezultat. Încearcă „școli” sau „MAI”.`
            )}
          </div>
          <div
            id={id}
            role="listbox"
            aria-label={t`Rezultate în buget`}
            className="max-h-[min(50dvh,440px)] overflow-y-auto overscroll-contain p-1"
          >
            {items.map((item, index) => {
              const domain = item.kind === 'domain'
              const Icon = domain ? Layers3 : Landmark
              return (
                <Link
                  key={item.id}
                  id={id + item.id}
                  {...lineLink(item.id)}
                  onClick={() => {
                    close()
                    setQuery('')
                    input.current?.blur()
                  }}
                  onMouseDown={(event) => event.preventDefault()}
                  role="option"
                  aria-selected={index === chosen}
                  tabIndex={-1}
                  className="flex items-center justify-between gap-2 rounded-lg px-2.5 py-2.5 text-sm hover:bg-muted aria-selected:bg-primary/10"
                >
                  <span>
                    <span className="flex items-center gap-1 text-[11px] font-medium text-foreground/75">
                      <Icon className="size-3" aria-hidden="true" />
                      {domain ? t({ message: 'Domeniu', context: 'spending purpose' }) : t`Instituție`}
                    </span>
                    <span className="font-semibold">{label(item)}</span>
                  </span>
                  <span className="flex shrink-0 flex-col items-end text-xs">
                    <strong className="text-[13px] tabular-nums">{amount(item.valuesRon.draft27)}</strong>
                    <Delta line={item} base={base} />
                  </span>
                </Link>
              )
            })}
          </div>
          {results.length > items.length && (
            <p className="border-t px-3 py-2 text-xs">{t`Primele zece rezultate. Scrie mai mult pentru a restrânge lista.`}</p>
          )}
        </div>
      )}
    </form>
  )
}
