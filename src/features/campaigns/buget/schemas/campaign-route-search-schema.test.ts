import { describe, expect, it } from 'vitest'
import { campaignNotificationsSearchSchema } from '@/routes/provocare_.notificari'
import { parseAppSearch } from '@/lib/router-search-codec'
import { CampaignCalendarRouteSearchSchema } from './campaign-calendar-search-schema'
import { CampaignRouteSearchSchema, resolveCampaignLocale } from './campaign-route-search-schema'

/** An address's search as the router reads it (the app's codec), then validated as the router does (`~standard`). */
const validated = (schema: { readonly '~standard': { readonly validate: (value: unknown) => unknown } }, search: string) =>
  schema['~standard'].validate(parseAppSearch(search))

describe('campaign-route-search-schema', () => {
  it('accepts ro and en values', () => {
    expect(CampaignRouteSearchSchema.parse({ lang: 'ro' }).lang).toBe('ro')
    expect(CampaignRouteSearchSchema.parse({ lang: 'en' }).lang).toBe('en')
    expect(
      CampaignRouteSearchSchema.parse({
        redirectUri: '/primarie/$cui/buget/provocari/test-module?lang=en',
      }).redirectUri,
    ).toBe('/primarie/$cui/buget/provocari/test-module?lang=en')
  })

  it('drops a value it cannot read and keeps the rest, never failing the page (a 500 on dev before)', () => {
    expect(validated(CampaignRouteSearchSchema, '?lang=de&section=&view=x&redirectUri=%2Fprovocare')).toEqual({ value: { redirectUri: '/provocare' } })
    expect(validated(CampaignRouteSearchSchema, '?section=65&redirectUri=%20&view=article&lang=en')).toEqual({ value: { view: 'article', lang: 'en' } })
    expect(validated(CampaignRouteSearchSchema, '?section=a&section=b')).toEqual({ value: {} })
  })

  it('drops an unreadable value on the calendar and notifications routes too', () => {
    expect(validated(CampaignCalendarRouteSearchSchema, '?lang=de')).toEqual({ value: {} })
    expect(validated(campaignNotificationsSearchSchema, '?from=&lang=en')).toEqual({ value: { lang: 'en' } })
    expect(validated(campaignNotificationsSearchSchema, '?from=%2Fprovocare')).toEqual({ value: { from: '/provocare' } })
  })

  it('resolves locale with ro fallback', () => {
    expect(resolveCampaignLocale(undefined)).toBe('ro')
    expect(resolveCampaignLocale({})).toBe('ro')
    expect(resolveCampaignLocale({ lang: 'en' })).toBe('en')
  })
})
