import type * as React from 'react'
import { render, screen } from '@/test/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { SearchResultItem } from './SearchResultItems'

let currentSearchState: Record<string, unknown> = {}

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to, search, ...props }: any) => {
    const href = typeof to === 'string' ? to : '#'
    const resolvedSearch =
      typeof search === 'function' ? search(currentSearchState) : search
    const query = resolvedSearch
      ? new URLSearchParams(
          Object.entries(resolvedSearch).reduce<Record<string, string>>(
            (result, [key, value]) => {
              if (value !== undefined) {
                result[key] = String(value)
              }
              return result
            },
            {},
          ),
        ).toString()
      : ''
    return <a href={query ? `${href}?${query}` : href} {...props}>
      {children}
    </a>
  },
  useSearch: () => currentSearchState,
}))

describe('SearchResultItem', () => {
  it('uses the preferred route for non-county UAT search results', () => {
    render(
      <ul>
        <SearchResultItem
          id="entity-result-1"
          entity={{
            cui: '4305857',
            name: 'Cluj-Napoca',
            entity_type: 'admin_municipality',
            is_uat: true,
          }}
          isActive={false}
          selectionBehavior="navigate-to-preferred-entity"
          onClick={vi.fn()}
        />
      </ul>,
    )

    expect(screen.getByRole('link')).toHaveAttribute('href', '/entities/4305857')
  })

  it('keeps the entity page route for direct entity navigation', () => {
    render(
      <ul>
        <SearchResultItem
          id="entity-result-2"
          entity={{
            cui: '4305857',
            name: 'Cluj-Napoca',
            entity_type: 'admin_municipality',
            is_uat: true,
          }}
          isActive={false}
          selectionBehavior="navigate-to-entity"
          onClick={vi.fn()}
        />
      </ul>,
    )

    expect(screen.getByRole('link')).toHaveAttribute('href', '/entities/4305857')
  })

  it('preserves the current search state in the generated href', () => {
    currentSearchState = {
      view: 'main-info',
      lang: 'en',
      currency: 'EUR',
    }

    render(
      <ul>
        <SearchResultItem
          id="entity-result-3"
          entity={{
            cui: '4305857',
            name: 'Cluj-Napoca',
            entity_type: 'admin_municipality',
            is_uat: false,
          }}
          isActive={false}
          selectionBehavior="navigate-to-entity"
          onClick={vi.fn()}
        />
      </ul>,
    )

    expect(screen.getByRole('link')).toHaveAttribute(
      'href',
      '/entities/4305857?view=main-info&lang=en&currency=EUR',
    )
  })

  const longName = {
    cui: '4305857',
    name: 'CONSILIUL LOCAL GALAUTAS SERVICIUL PUBLIC DE ALIMENTARE CU APA',
    entity_type: 'admin_municipality',
    is_uat: false,
    uat: { name: 'GALAUTAS', county_name: 'HARGHITA' },
  }
  const renderRow = (props: { icon?: React.ReactNode; isActive?: boolean; wrapName?: boolean } = {}) => {
    currentSearchState = {}
    const { container } = render(
      <ul>
        <SearchResultItem id="row" entity={longName} isActive={false} selectionBehavior="navigate-to-entity" onClick={vi.fn()} trailingContent="Al tău" {...props} />
      </ul>,
    )
    return container.querySelector('a > div') as HTMLElement
  }

  it('is the row every other page has when no icon is given', () => {
    expect(renderRow()).toMatchInlineSnapshot(`
      <div
        class="flex justify-between items-center"
      >
        <div
          class="flex flex-col items-start mr-4 min-w-0"
        >
          <div
            class="font-semibold text-slate-800 dark:text-slate-100 transition-colors truncate max-w-full group-hover:text-primary"
          >
            CONSILIUL LOCAL GALAUTAS SERVICIUL PUBLIC DE ALIMENTARE CU APA
          </div>
          <div
            class="text-sm text-slate-500 dark:text-slate-400"
          >
            CUI: 
            4305857
          </div>
          <div
            class="mt-0.5 flex items-center text-xs text-slate-400 dark:text-slate-500"
          >
            <svg
              aria-hidden="true"
              class="lucide lucide-map-pin h-3.5 w-3.5 mr-1.5 flex-shrink-0"
              fill="none"
              height="24"
              stroke="currentColor"
              stroke-linecap="round"
              stroke-linejoin="round"
              stroke-width="2"
              viewBox="0 0 24 24"
              width="24"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path
                d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"
              />
              <circle
                cx="12"
                cy="10"
                r="3"
              />
            </svg>
            GALAUTAS
             (Jud. 
            HARGHITA
            )
          </div>
        </div>
        <div
          class="flex items-center gap-3 flex-shrink-0"
        >
          <div
            class="min-w-[3rem] text-right"
          >
            Al tău
          </div>
          <svg
            aria-hidden="true"
            class="lucide lucide-external-link h-5 w-5 text-slate-400 dark:text-slate-500 transition-colors flex-shrink-0 group-hover:text-primary"
            fill="none"
            height="24"
            stroke="currentColor"
            stroke-linecap="round"
            stroke-linejoin="round"
            stroke-width="2"
            viewBox="0 0 24 24"
            width="24"
            xmlns="http://www.w3.org/2000/svg"
          >
            <path
              d="M15 3h6v6"
            />
            <path
              d="M10 14 21 3"
            />
            <path
              d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"
            />
          </svg>
        </div>
      </div>
    `)
  })

  it('takes another icon in the place and at the size of its own, unseen by a screen reader', () => {
    const own = renderRow().querySelector('.lucide-external-link') as SVGElement
    const ownClasses = [...own.classList].filter((name) => !name.startsWith('lucide'))
    const row = renderRow({ icon: <svg data-testid="plus" /> })

    expect(row.querySelector('.lucide-external-link')).toBeNull()
    const place = screen.getByTestId('plus').parentElement as HTMLElement
    expect(place).toHaveClass(...ownClasses)
    expect(place).toHaveAttribute('aria-hidden', 'true')
    expect(place).toBe(row.lastElementChild?.lastElementChild)
  })

  it('keeps a long name inside its column, so it ends in „…"', () => {
    const row = renderRow()
    expect(row.querySelector('.truncate')).toHaveClass('max-w-full')
  })

  it('lands above the site’s bottom bar in a narrow window with a mouse; with a finger the page stays where it is', () => {
    renderRow()
    expect(screen.getByRole('option')).toHaveClass('max-md:pointer-fine:scroll-mb-24', { exact: true })
  })

  it('gives a long name two lines when asked, still inside its column', () => {
    renderRow({ wrapName: true })
    const name = screen.getByText(longName.name)
    expect(name).toHaveClass('line-clamp-2', 'break-words', 'max-w-full')
    expect(name).not.toHaveClass('truncate')
  })
})
