import { describe, expect, it } from 'vitest'
import { referendumNotes } from './referendum-notes'
import type { ReferendumCounty, ReferendumDay } from './referendums'

const question = (verified: boolean) => ({ key: 'r2018' as const, wording: 'Q?', yes: 0.9, no: 0.1, voted: 10, registered: 20, notes: [], verified })
const county = (code: string, verified = true): ReferendumCounty => ({ code, yes: 0.9, no: 0.1, rate: null, voted: 1, registered: 2, notes: [], verified })

describe('referendumNotes', () => {
  it('alerts on figures not verified and counties not served', () => {
    const days: readonly ReferendumDay[] = [{ occurrence: 'o', day: '2018-10-06', validity: 'quorum_not_met', questions: [question(false)] }]
    const { alerts } = referendumNotes(days, [county('CJ', false), county('AB')])
    expect(alerts).toEqual([
      'Cifrele a 1 întrebări nu sunt încă toate verificate de platformă.',
      '40 județe nu sunt în datele referendumului ales; pe hartă sunt punctate.',
      'Cifrele din 1 județe nu sunt încă toate verificate de platformă.',
    ])
  })

  it('says the validity is as published and why no national rate is shown, with nothing read yet', () => {
    const { alerts, facts } = referendumNotes(undefined, undefined)
    expect(alerts).toEqual([])
    expect(facts.join(' ')).toMatch(/Validitatea .* e cea publicată/u)
    expect(facts.join(' ')).toMatch(/Nicio rată de prezență în toată țara/u)
  })
})
