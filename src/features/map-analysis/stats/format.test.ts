import { afterEach, describe, expect, it } from 'vitest'
import { i18n } from '@lingui/core'
import { formatNumber } from '@/lib/utils'
import { correlationWord, countText, formatCorrelation, formatCount, formatFactor, formatShare, formatTick, formatValue, residualText, unusualCountText } from './format'

/** The page's language, as `formatNumber` reads it (the test stand-in's `i18n` is a plain object). */
function setLocale(locale: string) {
  Object.defineProperty(i18n, 'locale', { value: locale, configurable: true, writable: true })
}

/** Intl puts a no-break space before „mil.”; the test reads it as a space. */
const plain = (text: string) => text.replace(/\s/gu, ' ')

describe('formatTick and formatValue', () => {
  const before = i18n.locale
  afterEach(() => setLocale(before))

  it('write numbers as the map’s table does in Romanian: „mii”, „mil.”, „mld.”', () => {
    setLocale('ro')
    expect(plain(formatTick(500))).toBe('500')
    expect(plain(formatTick(3010))).toBe('3,01 mii')
    expect(plain(formatTick(10_000_000))).toBe('10 mil.')
    expect(plain(formatTick(1_000_000_000))).toBe('1 mld.')
    expect(plain(formatValue(14_170_000, 'RON'))).toBe('14,17 mil. RON')
    expect(plain(formatValue(3010, 'loc.'))).toBe('3,01 mii loc.')
    expect(plain(formatValue(12.5, '%'))).toBe('12,5%')
  })

  it('give a bare number without a unit, and no number for a value that is not one', () => {
    expect(formatValue(500, undefined)).toBe(formatTick(500))
    expect(formatValue(Number.NaN, 'RON')).not.toMatch(/\d/)
  })
})

describe('countText', () => {
  it('counts in the nouns of the places the series has values for', () => {
    expect(countText('uat', 1)).toBe('1 UAT')
    expect(countText('uat', 25)).toBe('25 UATs')
    expect(countText('county', 1)).toBe('1 county')
    expect(countText('county', 41)).toBe('41 counties')
    expect(countText('group', 1)).toBe('1 group')
    expect(countText('group', 4)).toBe('4 groups')
  })
})

describe('formatCount and countText in the page’s language', () => {
  const before = i18n.locale
  afterEach(() => setLocale(before))

  it('write a count and a counted noun alike: „3,186 of 3,186” in English, „3.186 din 3.186” in Romanian', () => {
    setLocale('en')
    expect(formatCount(3186)).toBe('3,186')
    expect(countText('uat', 3186)).toBe('3,186 UATs')
    expect(countText('group', 1200)).toBe('1,200 groups')
    setLocale('ro')
    expect(formatCount(3186)).toBe('3.186')
    expect(countText('uat', 3186)).toMatch(/^3\.186 /u)
    expect(countText('county', 1042)).toMatch(/^1\.042 /u)
  })

  it('write the unusual count through the same formatter', () => {
    setLocale('en')
    expect(unusualCountText('uat', 3186)).toBe('3,186 unusual UATs')
    expect(unusualCountText('group', 1)).toBe('1 unusual group')
    setLocale('ro')
    expect(unusualCountText('uat', 1200)).toMatch(/^1\.200 /u)
  })
})

describe('residualText', () => {
  it('says a factor on a logarithmic side, rounded as „de 4,2 ori”', () => {
    expect(residualText(Math.log10(4.2), 'log', 'RON')).toBe(`${formatNumber(4.2)} times above the trend`)
    expect(residualText(-Math.log10(12.44), 'log', 'RON')).toBe(`${formatNumber(12.4)} times below the trend`)
  })

  it('says an amount in the series’ unit on a linear side', () => {
    expect(residualText(12_000_000, 'linear', 'RON')).toBe(`${formatValue(12_000_000, 'RON')} above the trend`)
    expect(residualText(-3010, 'linear', 'loc.')).toBe(`${formatValue(3010, 'loc.')} below the trend`)
  })
})

describe('correlationWord', () => {
  it('names the strength by the size, whatever the sign', () => {
    expect(correlationWord(0.8)).toBe('very strong relationship')
    expect(correlationWord(-0.93)).toBe('very strong relationship')
    expect(correlationWord(0.77)).toBe('strong relationship')
    expect(correlationWord(-0.6)).toBe('strong relationship')
    expect(correlationWord(0.4)).toBe('moderate relationship')
    expect(correlationWord(0.25)).toBe('weak relationship')
    expect(correlationWord(-0.2)).toBe('weak relationship')
    expect(correlationWord(0.19)).toBe('no visible relationship')
    expect(correlationWord(0)).toBe('no visible relationship')
  })
})

describe('formatShare, formatFactor and formatCorrelation', () => {
  it('gives a share with at most one decimal, and no share of nothing', () => {
    expect(formatShare(42, 1000)).toBe(`${formatNumber(4.2)}%`)
    expect(formatShare(1, 3)).toBe(`${formatNumber(33.3)}%`)
    expect(formatShare(3, 0)).toBe('–')
  })

  it('rounds a factor to fewer decimals the larger it is', () => {
    expect(formatFactor(215.4)).toBe(`×${formatNumber(215)}`)
    expect(formatFactor(12.44)).toBe(`×${formatNumber(12.4)}`)
    expect(formatFactor(0.1666)).toBe(`×${formatNumber(0.17)}`)
    expect(formatFactor(Number.POSITIVE_INFINITY)).toBe('–')
  })

  it('writes a negative correlation with a real minus sign, and none for a value that rounds to zero', () => {
    expect(formatCorrelation(-0.414)).toBe(`−${formatNumber(0.41)}`)
    expect(formatCorrelation(0.926)).toBe(formatNumber(0.93))
    expect(formatCorrelation(-0.004)).toBe(formatNumber(0))
  })
})
