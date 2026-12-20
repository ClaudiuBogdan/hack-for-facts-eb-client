import { expect, it } from 'vitest'
import data from './data.json'
import { NATIONAL_CLAIMS } from '../../national-findings'

it('matches the five-year domestic balances with the chapter and the two January population totals', () => {
  const claimed = (key: string) => NATIONAL_CLAIMS.find((c) => c.id === 'MET.' + key)!.value
  const metrics = data.metro.map((c) => ({ ...c, net: c.netCore + c.netRing }))
  expect(new Set(metrics.map((c) => c.id)).size).toBe(100)
  const positive = metrics.filter((c) => c.net > 0)
  expect(positive).toHaveLength(claimed('positive'))
  expect(metrics.filter((c) => c.net < 0)).toHaveLength(claimed('negative'))
  expect(metrics.filter((c) => c.netRing > 0)).toHaveLength(claimed('rings'))
  expect(metrics.filter((c) => c.netRing > 0 && c.net < 0)).toHaveLength(claimed('offset'))
  expect(metrics.filter((c) => c.netRing > 0 && c.dr < 0)).toHaveLength(44)
  expect(positive.filter((c) => c.dc + c.dr < 0)).toHaveLength(claimed('falling'))
  expect(positive.sort((a, b) => b.net - a.net).map((c) => c.id)).toEqual([
    '179132',
    '54975',
    '155243',
    '40198',
    '95060',
    '143450',
    '26564',
    '60419',
    '1017',
    '9262',
    '114319',
    '146502',
    '87291',
    '136526',
  ])
  expect(metrics.find((c) => c.id === '125347')).toMatchObject({
    netCore: -claimed('slatinaCore'),
    netRing: claimed('slatinaRing'),
    net: -claimed('slatinaLoss'),
  })
  expect(metrics.find((c) => c.id === '179132')?.net).toBe(claimed('capital'))
  expect(claimed('capital') - claimed('rest')).toBe(claimed('all'))
})
