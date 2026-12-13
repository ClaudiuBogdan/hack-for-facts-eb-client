import { describe, expect, it } from 'vitest'
import {
  billBucketFor,
  bucketFor,
  buildWindowGrid,
  buildYearGrid,
  RO_MONTHS_SHORT,
  rollingWindow,
  speechBucketFor,
  weekdayLabels,
} from './vote-activity-grid'

/** UTC weekday (0 = Sun … 6 = Sat) for a `YYYY-MM-DD` cell. */
function utcDay(iso: string): number {
  return new Date(`${iso}T00:00:00Z`).getUTCDay()
}

describe('buildYearGrid', () => {
  it('is Monday-first: every week starts on a Monday and has 7 days', () => {
    const grid = buildYearGrid(2026)
    for (const week of grid.weeks) {
      expect(week.days).toHaveLength(7)
      expect(utcDay(week.days[0]!.isoDate)).toBe(1) // Monday
      expect(utcDay(week.days[6]!.isoDate)).toBe(0) // Sunday
    }
  })

  it('pads a year starting mid-week (2026 starts Thursday)', () => {
    const grid = buildYearGrid(2026)
    const first = grid.weeks[0]!.days
    // Monday of that week is 2025-12-29; Jan 1 lands on row 3 (Thursday).
    expect(first[0]).toEqual({ isoDate: '2025-12-29', inYear: false })
    expect(first[3]).toEqual({ isoDate: '2026-01-01', inYear: true })
    expect(utcDay('2026-01-01')).toBe(4) // Thursday
  })

  it('handles a leap year (2024) — includes Feb 29, starts on a Monday', () => {
    const grid = buildYearGrid(2024)
    // 2024-01-01 is a Monday, so no leading pad.
    expect(grid.weeks[0]!.days[0]).toEqual({ isoDate: '2024-01-01', inYear: true })
    const allInYear = grid.weeks
      .flatMap((w) => w.days)
      .filter((d) => d.inYear)
      .map((d) => d.isoDate)
    expect(allInYear).toContain('2024-02-29')
    expect(allInYear).toHaveLength(366)
  })

  it('non-leap year has 365 in-year cells', () => {
    const inYear = buildYearGrid(2025)
      .weeks.flatMap((w) => w.days)
      .filter((d) => d.inYear)
    expect(inYear).toHaveLength(365)
  })

  it('emits one ascending month label per month, anchored to the 1st', () => {
    const grid = buildYearGrid(2026)
    expect(grid.monthLabels).toHaveLength(12)
    expect(grid.monthLabels.map((m) => m.month)).toEqual([
      0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11,
    ])
    // January sits in the first column; each label's column holds that month's 1st.
    expect(grid.monthLabels[0]).toMatchObject({ columnIndex: 0, month: 0, label: 'ian.' })
    for (const label of grid.monthLabels) {
      const column = grid.weeks[label.columnIndex]!
      const first = column.days.find(
        (d) => d.inYear && d.isoDate.endsWith('-01'),
      )
      expect(first?.isoDate.slice(5, 7)).toBe(
        String(label.month + 1).padStart(2, '0'),
      )
    }
  })

  it('exposes 12 month + 7 weekday labels', () => {
    expect(RO_MONTHS_SHORT).toHaveLength(12)
    expect(weekdayLabels('ro')).toHaveLength(7)
    expect(weekdayLabels('ro')[0]).toBe('L')
    expect(weekdayLabels('en')[1]).toBe('Tu')
  })
})

describe('buildWindowGrid', () => {
  it('draws a window that CROSSES a year, labelling both halves', () => {
    // The rolling "last 12 months" is the reason this exists: a year-only
    // builder cannot draw August 2025 → July 2026 at all.
    const grid = buildWindowGrid({
      startIso: '2025-08-01',
      endIso: '2026-07-31',
    })
    expect(grid.monthLabels).toHaveLength(12)
    expect(grid.monthLabels.map((label) => label.month)).toEqual([
      7, 8, 9, 10, 11, 0, 1, 2, 3, 4, 5, 6,
    ])
    const inWindow = grid.weeks
      .flatMap((week) => week.days)
      .filter((day) => day.inYear)
    expect(inWindow[0]!.isoDate).toBe('2025-08-01')
    expect(inWindow[inWindow.length - 1]!.isoDate).toBe('2026-07-31')
  })

  it('labels a month whose 1st falls outside the window', () => {
    // A rolling window can start mid-month; the label anchors to the first day
    // of that month it actually contains, or the month would go unnamed.
    const grid = buildWindowGrid({
      startIso: '2026-03-15',
      endIso: '2026-04-10',
    })
    expect(grid.monthLabels.map((label) => label.month)).toEqual([2, 3])
  })
})

describe('rollingWindow', () => {
  it('spans `months` calendar months, ending today and starting on a 1st', () => {
    const window = rollingWindow({
      months: 12,
      today: new Date('2026-07-29T11:00:00Z'),
    })
    expect(window).toEqual({
      startIso: '2025-08-01',
      endIso: '2026-07-29',
      years: [2025, 2026],
      anchorYear: 2026,
    })
  })

  it('does NOT overflow out of a short target month (the 31st bug)', () => {
    // `setUTCMonth` before `setUTCDate(1)` would land on 2025-05-01 here,
    // silently dropping April from a window that claims to hold 12 months.
    const window = rollingWindow({
      months: 12,
      today: new Date('2026-03-31T00:00:00Z'),
    })
    expect(window.startIso).toBe('2025-04-01')
    expect(window.endIso).toBe('2026-03-31')
  })

  it('reports ONE year when the window does not cross a January', () => {
    const window = rollingWindow({
      months: 6,
      today: new Date('2026-06-15T00:00:00Z'),
    })
    expect(window).toEqual({
      startIso: '2026-01-01',
      endIso: '2026-06-15',
      years: [2026],
      anchorYear: 2026,
    })
  })

  it('is timezone-stable: a late-evening local time still keys off the UTC day', () => {
    const window = rollingWindow({
      months: 12,
      today: new Date('2026-01-01T23:30:00Z'),
    })
    expect(window.startIso).toBe('2025-02-01')
    expect(window.endIso).toBe('2026-01-01')
    expect(window.years).toEqual([2025, 2026])
  })
})

describe('bucketFor', () => {
  it('maps counts to fixed intensity buckets at the boundaries', () => {
    expect(bucketFor(0)).toBe(0)
    expect(bucketFor(1)).toBe(1)
    expect(bucketFor(9)).toBe(1)
    expect(bucketFor(10)).toBe(2)
    expect(bucketFor(29)).toBe(2)
    expect(bucketFor(30)).toBe(3)
    expect(bucketFor(99)).toBe(3)
    expect(bucketFor(100)).toBe(4)
    expect(bucketFor(280)).toBe(4)
  })

  it('treats negative/zero as empty', () => {
    expect(bucketFor(-5)).toBe(0)
  })
})

describe('billBucketFor', () => {
  it('maps bills-per-day to the 0 / 1–4 / 5–14 / 15–29 / 30+ buckets', () => {
    expect(billBucketFor(0)).toBe(0)
    expect(billBucketFor(1)).toBe(1)
    expect(billBucketFor(4)).toBe(1)
    expect(billBucketFor(5)).toBe(2)
    expect(billBucketFor(14)).toBe(2)
    expect(billBucketFor(15)).toBe(3)
    expect(billBucketFor(29)).toBe(3)
    expect(billBucketFor(30)).toBe(4)
    expect(billBucketFor(50)).toBe(4)
  })

  it('spreads the MEASURED day distribution across the whole ramp', () => {
    // Measured over the 600 most recently-updated bills: p50 = 9, p90 = 24,
    // max = 50. This ramp puts the median mid-scale and reaches the darkest
    // band; the vote ramp would leave the median palest and its top band unused.
    expect(billBucketFor(9)).toBe(2)
    expect(billBucketFor(50)).toBe(4)
    expect(bucketFor(9)).toBe(1)
    expect(bucketFor(50)).toBe(3)
  })

  it('treats negative/zero as empty', () => {
    expect(billBucketFor(-3)).toBe(0)
  })
})

describe('speechBucketFor', () => {
  it('maps speech-turn counts to the 0 / 1–2 / 3–5 / 6–12 / 13+ buckets', () => {
    expect(speechBucketFor(0)).toBe(0)
    expect(speechBucketFor(1)).toBe(1)
    expect(speechBucketFor(2)).toBe(1)
    expect(speechBucketFor(3)).toBe(2)
    expect(speechBucketFor(5)).toBe(2)
    expect(speechBucketFor(6)).toBe(3)
    expect(speechBucketFor(12)).toBe(3)
    expect(speechBucketFor(13)).toBe(4)
    expect(speechBucketFor(200)).toBe(4)
  })

  it('treats negative/zero as empty', () => {
    expect(speechBucketFor(-2)).toBe(0)
  })
})

it('uses English calendar labels without shifting the day', async () => {
  const { formatActivityDate } = await import('./activity-heatmap-format')
  expect(buildYearGrid(2026, 'en').monthLabels[2]?.label).toBe('Mar')
  expect(formatActivityDate('2026-03-20', 'en')).toBe('20 March 2026')
  expect(formatActivityDate('2026-03-20', 'ro')).toBe('20 martie 2026')
})
