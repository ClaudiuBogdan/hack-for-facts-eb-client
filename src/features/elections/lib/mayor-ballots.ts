type BallotDates = { readonly general: string; readonly repeats: Readonly<Record<string, string>> }

export const MAYOR_YEARS = ['2024', '2020', '2016', '2012'] as const
type MayorYear = (typeof MAYOR_YEARS)[number]

// The year identifies the edition even when the repeat falls in January of the next year.
const DECISIVE_BALLOTS: Record<MayorYear, BallotDates> = {
  '2012': { general: '2012-06-10', repeats: {
    '102419': '2012-06-24', '108268': '2012-06-24', '12509': '2012-06-24',
    '153909': '2012-06-24', '41471': '2012-06-24', '60482': '2012-06-24',
  } },
  '2016': { general: '2016-06-05', repeats: { '158779': '2016-06-19', '50399': '2016-06-19' } },
  '2020': { general: '2020-09-27', repeats: { '34262': '2020-10-11', '151996': '2020-10-11', '158010': '2020-10-11', '51056': '2021-01-24' } },
  '2024': { general: '2024-06-09', repeats: { '6468': '2024-06-23', '116046': '2024-06-23', '63286': '2024-07-07' } },
}

export function mayorOccurrence(year: MayorYear, siruta?: string) {
  const { general, repeats } = DECISIVE_BALLOTS[year]
  return `ro:local:${year}:${siruta ? repeats[siruta] ?? general : general}`
}

export function mayorBallotDays(year: MayorYear) {
  const { general, repeats } = DECISIVE_BALLOTS[year]
  return [...new Set([general, ...Object.values(repeats)])].sort().map(date => `ro:local:${year}:${date}`)
}
