import { t } from '@lingui/core/macro'
import { Link, useHydrated } from '@tanstack/react-router'
import { ArrowDown, ArrowUp, ArrowDownWideNarrow, Download } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { cn } from '@/lib/utils'
import type { ProposalSearch } from '../proposal-search'
import type { Base, BudgetLine } from './api/proposal'
import { download } from './api/download'
import { PATH, route } from './navigation'
import { linkStyle } from './shared'

type Counts = { readonly all: number; readonly up: number; readonly down: number }

export function DirectionLinks({ all, up, down }: Counts) {
  const sens = route.useSearch({ select: (search) => search.sens })
  const filters = [
    { value: undefined, text: t`Toate`, count: all },
    { value: 'crestere', text: t`Creșteri`, count: up },
    { value: 'scadere', text: t`Scăderi`, count: down },
    { value: 'schimbat', text: t`Sens diferit`, count: null },
  ] as const
  return (
    <nav aria-label={t`Filtrează după schimbare`} className="flex w-full items-center justify-between gap-0 sm:w-auto sm:gap-1">
      {filters.map(({ value, text, count }) => {
        const active = sens === value
        return (
          <Link
            key={text}
            to={PATH}
            preload={false}
            hash="tabel"
            resetScroll={false}
            hashScrollIntoView={false}
            search={(old) => ({ ...old, sens: active ? undefined : value })}
            aria-current={active ? 'true' : undefined}
            className={cn(
              'inline-flex min-h-9 items-center gap-1 rounded-md px-1 text-[12px] font-semibold min-[400px]:px-2 sm:px-2.5 sm:text-[13px]',
              active ? 'bg-[#171a3a] text-white dark:bg-white dark:text-[#171a3a]' : 'hover:bg-foreground/5',
            )}
          >
            {value === 'crestere' && (
              <ArrowUp className={cn('hidden size-3.5 min-[400px]:inline-block', !active && 'text-primary')} aria-hidden="true" />
            )}
            {value === 'scadere' && (
              <ArrowDown
                className={cn('hidden size-3.5 min-[400px]:inline-block', !active && 'text-[#b12c48] dark:text-rose-300')}
                aria-hidden="true"
              />
            )}
            {text}
            {count !== null && <span className="hidden text-xs font-normal tabular-nums opacity-80 min-[365px]:inline">{count}</span>}
            {active && sens && <span className="sr-only">{t`Elimină filtrul`}</span>}
          </Link>
        )
      })}
    </nav>
  )
}

type Options = {
  readonly id: string
  readonly open: boolean
  readonly visible: readonly BudgetLine[]
  readonly base: Base
  readonly exact: boolean
  readonly toggle: () => void
}

export function TableOptions({ id, open, visible, base, exact, toggle }: Options) {
  const order = route.useSearch({ select: (search) => search.ordine })
  const navigate = route.useNavigate()
  const hydrated = useHydrated()
  const sorts: Record<NonNullable<ProposalSearch['ordine']> | 'suma', string> = {
    suma: t`Suma pe 2027`,
    diferenta: t`Diferența în lei`,
    procent: t`Variația în %`,
    nume: t`Nume A–Z`,
  }
  return (
    <div id={id} className={cn('flex flex-wrap items-center gap-3 text-[13px]', hydrated && !open && 'hidden sm:flex')}>
      {hydrated ? (
        <>
          <Select
            value={order ?? 'suma'}
            onValueChange={(value) => {
              if (value !== 'suma' && value !== 'diferenta' && value !== 'procent' && value !== 'nume') return
              void navigate({
                search: (old) => ({ ...old, ordine: value === 'suma' ? undefined : value }),
                hash: 'tabel',
                resetScroll: false,
                hashScrollIntoView: false,
              })
            }}
          >
            <SelectTrigger
              aria-label={t`Ordonează după`}
              className="h-9 w-auto gap-2 border-current/20 bg-white/40 font-medium shadow-none dark:bg-transparent"
            >
              <ArrowDownWideNarrow aria-hidden="true" className="size-4" />
              <SelectValue />
            </SelectTrigger>
            <SelectContent align="start">
              {Object.entries(sorts).map(([v, text]) => (
                <SelectItem value={v} key={v}>
                  {text}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <button type="button" className={cn(linkStyle, 'min-h-9 font-medium')} onClick={toggle}>
            {exact ? t`Sume rotunjite` : t`Sume exacte în lei`}
          </button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="gap-1.5"
            disabled={!visible.length}
            onClick={() => download(visible, base)}
          >
            <Download aria-hidden="true" />
            {t`Descarcă CSV`}
          </Button>
        </>
      ) : (
        <Link
          to={PATH}
          preload={false}
          hash="tabel"
          search={(old) => ({ ...old, ordine: order === 'diferenta' ? undefined : 'diferenta' })}
        >
          {order === 'diferenta' ? t`Ordonează după sumă` : t`Ordonează după diferență`}
        </Link>
      )}
    </div>
  )
}
