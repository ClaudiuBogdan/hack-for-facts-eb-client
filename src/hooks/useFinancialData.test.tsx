import { renderToString } from 'react-dom/server'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { describe, expect, it } from 'vitest'
import { useFinancialData, type MinimalExecutionLineItem } from './useFinancialData'

function line(code: string, name: string, amount: number, accountCategory: 'ch' | 'vn' = 'ch'): MinimalExecutionLineItem {
  return {
    account_category: accountCategory,
    amount,
    functionalClassification: { functional_code: code, functional_name: name },
    economicClassification: { economic_code: '20.01.01', economic_name: 'Furnituri de birou' },
  } as MinimalExecutionLineItem
}

/** The chapters as the server renders them: one pass, no effects, no query resolving later. */
function Chapters({ items }: { readonly items: MinimalExecutionLineItem[] }) {
  const { filteredExpenseGroups, filteredIncomeGroups } = useFinancialData(items, null, null)
  return (
    <ul>
      {[...filteredExpenseGroups, ...filteredIncomeGroups].map((chapter) => (
        <li key={`${chapter.prefix}-${chapter.description}`}>{chapter.description}</li>
      ))}
    </ul>
  )
}

describe('useFinancialData on the server (QA SEO-037)', () => {
  it('names every functional chapter on the first render', () => {
    // Inside a query client, as on the page: the names must not wait for a query to resolve.
    const html = renderToString(
      <QueryClientProvider client={new QueryClient()}>
        <Chapters
          items={[
            line('66.02.06', 'Spitale generale', 2_972_661_748.36),
            line('84.02.03', 'Transport în comun', 1_933_971_060.09),
            line('07.02.01', 'Impozitul pe clădiri', 120, 'vn'),
          ]}
        />
      </QueryClientProvider>,
    )

    // The tests' Lingui locale is English.
    expect(html).toContain('Health')
    expect(html).toContain('Transport')
    expect(html).not.toContain('Neclasificat')
  })
})
