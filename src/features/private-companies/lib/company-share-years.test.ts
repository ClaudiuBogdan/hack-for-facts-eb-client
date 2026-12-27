import { describe, expect, it } from 'vitest'
import { companyProfile, financialYear } from './company-profile.fixture'
import { buildCompanyProfileModel } from './company-profile-model'
import { sharedTurnover } from './company-share-years'

const modelOf = (turnovers: Readonly<Record<number, number>>) =>
  buildCompanyProfileModel(companyProfile({ financials: Object.entries(turnovers).map(([year, turnover]) => financialYear(Number(year), { turnover })) }))

describe('sharedTurnover: the year a share picture is of, and the years beside it', () => {
  it('takes the latest year and at most five in a row', () => {
    const shared = sharedTurnover(modelOf({ 2019: 1, 2020: 2, 2021: 3, 2022: 4, 2023: 5, 2024: 6, 2025: 7 }))
    expect(shared).toMatchObject({ shown: { year: 2025, turnover: 7 }, isLatest: true })
    expect(shared?.compared.map(({ year }) => year)).toEqual([2021, 2022, 2023, 2024, 2025])
  })

  it('takes the last year above zero when the latest is zero, and nothing when none is', () => {
    expect(sharedTurnover(modelOf({ 2023: 5, 2024: 6, 2025: 0 }))).toMatchObject({ shown: { year: 2024, turnover: 6 }, isLatest: false })
    expect(sharedTurnover(modelOf({ 2024: 0, 2025: 0 }))).toBeNull()
  })

  it('puts no years beside a figure their last one does not agree with', () => {
    const model = modelOf({ 2023: 5, 2024: 6, 2025: 7 })
    const other = (turnover: number) => ({ ...model, series: { ...model.series, turnover: model.series.turnover.map((point) => (point.year === 2025 ? { ...point, value: turnover } : point)) } })
    expect(sharedTurnover(other(7))?.compared).toHaveLength(3)
    expect(sharedTurnover(other(8))).toMatchObject({ shown: { year: 2025, turnover: 7 }, compared: [] })
  })
})
