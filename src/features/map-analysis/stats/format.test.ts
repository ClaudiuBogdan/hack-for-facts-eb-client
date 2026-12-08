import { afterEach, describe, expect, it } from 'vitest'
import { i18n } from '@lingui/core'
import { formatNumber } from '@/lib/utils'
import {
  correlationWord,
  countText,
  formatBinRange,
  formatCorrelation,
  formatCount,
  formatFactor,
  formatRange,
  formatShare,
  formatTick,
  formatValue,
  hasVisibleRelationship,
  medianFactorText,
  residualText,
  unusualCountText,
} from './format'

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

// The four maths audits of 8 Dec: the expected texts are written by hand from CLDR's compact patterns (ro „mii”, „mil.”,
// „mld.”, decimal comma; en-US „K”, „M”, „B”) and the rulings' wording.
describe('the report’s formats after the maths audits', () => {
  const before = i18n.locale
  afterEach(() => setLocale(before))

  it('switches „mii / mil. / mld.” at 1,000 and 1,000,000, Intl rounding 999,999 up to 1 mil.', () => {
    setLocale('ro')
    expect(plain(formatTick(999.5))).toBe('999,5')
    expect(plain(formatTick(1000))).toBe('1 mii')
    expect(plain(formatTick(999_999))).toBe('1 mil.')
    expect(plain(formatTick(1_000_000))).toBe('1 mil.')
    expect(plain(formatValue(999.5, 'RON'))).toBe('999,5 RON')
    expect(plain(formatValue(1000, 'RON'))).toBe('1 mii RON')
    expect(plain(formatValue(999_999, 'RON'))).toBe('1 mil. RON')
    expect(plain(formatValue(1_000_000, 'RON'))).toBe('1 mil. RON')
  })

  it('writes ticks and money in one convention in English: K, M, B (datapath Minor 5)', () => {
    setLocale('en')
    expect(formatTick(1_000_000_000)).toBe('1B')
    expect(plain(formatValue(1_000_000_000, 'RON'))).toBe('RON 1B')
    expect(formatTick(199_530_000)).toBe('199.53M')
    expect(formatTick(3010)).toBe('3.01K')
    expect(plain(formatRange(199_530_000, 251_190_000, 'RON'))).toBe('199.53M – 251.19M RON')
  })

  it('leaves the Romanian ticks as they were', () => {
    setLocale('ro')
    expect(plain(formatTick(199_530_000))).toBe('199,53 mil.')
    expect(plain(formatRange(10_000_000, 12_590_000, 'RON'))).toBe('10 mil. – 12,59 mil. RON')
    expect(plain(formatRange(1, 2.5, '%'))).toBe('1 – 2,5%')
    expect(plain(formatRange(1000, 2000, 'RON/capita'))).toBe('1 mii – 2 mii RON/capita')
  })

  it('says a share below 0.1 % as „under 0.1%”, never „0%” (methodology M3)', () => {
    setLocale('ro')
    expect(formatShare(1, 3186)).toBe('under 0,1%')
    expect(formatShare(0, 3186)).toBe('0%')
    expect(formatShare(4, 3186)).toBe('0,1%')
    setLocale('en')
    expect(formatShare(1, 3186)).toBe('under 0.1%')
  })

  it('says a factor below 0.01 as „< ×0,01”, and none for a value or a median of 0 or less (methodology M4)', () => {
    setLocale('ro')
    expect(formatFactor(0.004)).toBe('< ×0,01')
    expect(formatFactor(0.01)).toBe('×0,01')
    expect(formatFactor(0)).toBe('–')
    expect(formatFactor(-2.5)).toBe('–')
    expect(medianFactorText(1, 250)).toBe('< ×0,01')
    expect(medianFactorText(0, 250)).toBeUndefined()
    expect(medianFactorText(-500, 250)).toBeUndefined()
    expect(medianFactorText(500, 0)).toBeUndefined()
    expect(medianFactorText(500, 250)).toBe('×2')
  })

  it('says a residual of 0, or one that rounds to nothing, as on the trend (tests F10, F17)', () => {
    setLocale('ro')
    expect(residualText(0, 'log', 'RON')).toBe('on the trend')
    expect(residualText(0, 'linear', 'RON')).toBe('on the trend')
    expect(residualText(-1e-15, 'log', 'RON')).toBe('on the trend')
    expect(residualText(1e-9, 'linear', 'RON')).toBe('on the trend')
    expect(residualText(Math.log10(1.5), 'log', 'RON')).toBe('1,5 times above the trend')
  })

  it('writes a bin with its lower edge in and its upper edge out, the last bin with both in (methodology M10)', () => {
    setLocale('ro')
    expect(plain(formatBinRange(10_000_000, 12_590_000, false, 'RON'))).toBe('from 10 mil. to under 12,59 mil. RON')
    expect(plain(formatBinRange(10_000_000, 12_590_000, true, 'RON'))).toBe('from 10 mil. to 12,59 mil. RON, inclusive')
    expect(plain(formatBinRange(0, 10, false, undefined))).toBe('from 0 to under 10')
  })

  it('writes a bin of one value as that value, not as a range from it to itself (Astra r1 3)', () => {
    setLocale('ro')
    expect(plain(formatBinRange(10, 10, true, 'RON'))).toBe('exactly 10 RON')
    expect(plain(formatBinRange(10, 10, true, undefined))).toBe('exactly 10')
  })

  it('writes a bin of one value with every digit it needs to read back as itself (Astra r2)', () => {
    setLocale('ro')
    expect(plain(formatBinRange(0.001, 0.001, true, undefined))).toBe('exactly 0,001')
    expect(plain(formatBinRange(12_589_254.1179, 12_589_254.1179, true, 'RON'))).toBe('exactly 12.589.254,1179 RON')
    expect(plain(formatBinRange(1e308, 1e308, true, undefined))).toBe('exactly 1E308')
    setLocale('en')
    expect(plain(formatBinRange(0.001, 0.001, true, undefined))).toBe('exactly 0.001')
  })

  it('has a visible relationship from |ρ| = 0.2, where the word stops saying none', () => {
    expect(hasVisibleRelationship(0.2)).toBe(true)
    expect(hasVisibleRelationship(-0.2)).toBe(true)
    expect(hasVisibleRelationship(0.19)).toBe(false)
    expect(correlationWord(0.19)).toBe('no visible relationship')
  })
})

// The tests audit's proposals (P8): independent of the code, by hand.
describe('formats, exact (audit P8)', () => {
  const before = i18n.locale
  afterEach(() => setLocale(before))

  it('rounds a share to the nearest tenth: 2/3 → 66,7%', () => {
    setLocale('ro')
    expect(formatShare(2, 3)).toBe('66,7%')
  })

  it('keeps the minus on a correlation that rounds to −0,01', () => {
    setLocale('ro')
    expect(formatCorrelation(-0.007)).toBe('−0,01')
  })

  it('writes a range with the unit once, at the end', () => {
    setLocale('ro')
    expect(plain(formatRange(10_000_000, 12_590_000, 'RON'))).toBe('10 mil. – 12,59 mil. RON')
  })
})

// Round 2 of the maths fixes: the word follows ρ as printed, two decimals (M-5).
describe('the correlation word follows ρ as printed', () => {
  it('counts 0.197, printed 0,2, as a visible relationship, and 0.194, printed 0,19, as none', () => {
    expect(hasVisibleRelationship(0.197)).toBe(true)
    expect(correlationWord(0.197)).toBe('weak relationship')
    expect(hasVisibleRelationship(-0.194)).toBe(false)
    expect(correlationWord(-0.194)).toBe('no visible relationship')
    // The same at the other bands: 0.795 prints 0,8.
    expect(correlationWord(0.795)).toBe('very strong relationship')
  })
})
