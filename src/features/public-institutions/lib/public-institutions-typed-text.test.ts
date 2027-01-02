import { describe, expect, it } from 'vitest'
import categories from '@/assets/entity-categories.json'
import tags from '@/assets/entity-tags.json'
import { defaultEntityAnalyticsFilter } from '@/lib/entity-analytics-query'
import type { AnalyticsFilterType } from '@/schemas/charts'
import { holdsTypedText } from './public-institutions-typed-text'

const typedIn = (filter: Record<string, unknown>) => holdsTypedText({ filter: { ...defaultEntityAnalyticsFilter, ...filter } as AnalyticsFilterType, sortBy: 'total_amount', page: 1, pageSize: 25 })

describe('holdsTypedText', () => {
  it('takes every kind of institution and every tag the site’s filters offer', () => {
    const everyTag = [...new Set(JSON.stringify(tags).match(/"[a-z_]+::[^"]+"/gu)?.map((tag) => tag.slice(1, -1)))]

    expect(everyTag.length).toBeGreaterThan(100)
    expect(everyTag.filter((tag) => typedIn({ tags: [tag] }))).toEqual([])
    expect(Object.keys(categories.categories).filter((type) => typedIn({ entity_types: [type] }))).toEqual([])
  })

  it('takes no text under a key it does not know', () => {
    expect(typedIn({ later_key: 'cuvant' })).toBe(true)
    expect(typedIn({ later_key: 7 })).toBe(false)
  })
})
