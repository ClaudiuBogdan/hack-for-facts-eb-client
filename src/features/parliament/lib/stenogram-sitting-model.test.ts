import { describe, expect, it } from 'vitest'
import { ParliamentStenogramSegmentSchema, type ParliamentStenogramSegment, type ParliamentVoteSummary } from '@/schemas/parliament'
import {
  buildSittingMoments,
  buildSittingSpeakers,
  countSittingSpeakers,
  dayVotesFigure,
  dayVotesShown,
  listOf,
  momentKindOf,
  plannedAgendaFor,
  rosterChambersFor,
  sittingChairNames,
  sittingSpeakers,
  weekdayOf,
} from './stenogram-sitting-model'
import { formatSittingHeadingDay, sittingHeadingMessage } from './stenogram-sitting-heading'

/** The notes and fields below are copied from the API's transcripts (dev API, 10 Dec 2026). */

const CDEP_9095_OPENING =
  'Şedinţa a început la ora 16.01.\n\nLucrările şedinţei au fost conduse, în prima parte, de domnul deputat Bogdan-Gruia Ivan, vicepreşedinte al Camerei Deputaţilor, asistat de doamna deputat Verginia Vedinaş şi de domnul deputat Ovidiu Victor Ganţ, secretari ai Camerei Deputaţilor.\n\nA doua parte a şedinţei a fost condusă de doamna deputat Gianina Şerban, vicepreşedinte al Camerei Deputaţilor.'
const CDEP_9095_PAUSE = 'După pauză\n\n(În continuare, lucrările şedinţei au fost conduse de doamna deputat Gianina Şerban, vicepreşedinte al Camerei Deputaţilor.)'
const CDEP_9095_PRESIDING = 'doamna deputat Gianina Şerban, vicepreşedinte al Camerei Deputaţilor'

const SENAT_9811_PRESIDING =
  'domnul Mircea Abrudean, președintele Senatului, înlocuit de domnul Mihai Coteț, vicepreședinte al Senatului, asistați de doamnele Doina-Elena Federovici și Ana-Cynthia-Ioana Păun, secretari ai Senatului'

const CDEP_7188_PRESIDING =
  'domnul deputat Valeriu Ştefan Zgonea, preşedintele Camerei Deputaţilor, şi de domnul deputat Miron Tudor Mitrea, vicepreşedinte al Camerei Deputaţilor, asistaţi'
const CDEP_7188_NOTES = [
  'Şedinţa a început la ora 9,28.\n\nLucrările au fost conduse de domnul deputat Dinu Giurescu, preşedintele de vârstă al Camerei Deputaţilor, asistat de doamna deputat Elena Cătălina Ştefănescu şi de domnul deputat Molnar Zsolt, secretari.\n\nDupă alegerea preşedintelui, vicepreşedinţilor, secretarilor şi chestorilor Camerei Deputaţilor, şedinţa a fost condusă de domnul deputat Valeriu Ştefan Zgonea, preşedintele Camerei Deputaţilor, şi de domnul deputat Miron Tudor Mitrea, vicepreşedinte al Camerei Deputaţilor, asistaţi de domnii deputaţi Niculae Mircovici şi Eugen Nicolicea, secretari ai Camerei Deputaţilor.',
  'În continuare şedinţa este condusă de domnul deputat Valeriu Ştefan Zgonea, preşedintele Camerei Deputaţilor, asistat de doamna deputat Elena Cătălina Ştefănescu şi de domnul deputat Molnar Zsolt, secretari.',
  'După pauză\n\nÎn continuare, lucrările sunt conduse de domnul deputat Valeriu Ştefan Zgonea, preşedintele Camerei Deputaţilor, asistat de domnii deputaţi Niculae Mircovici şi Eugen Nicolicea, secretari ai Camerei Deputaţilor.',
  'În continuare, şedinţa este condusă de domnul deputat Miron Tudor Mitrea, vicepreşedinte al Camerei Deputaţilor, asistat de domnii deputaţi Niculae Mircovici şi Eugen Nicolicea, secretari ai Camerei Deputaţilor.',
]

/** `cdep:9080`, a joint sitting; the served `presidingText` is cut short by the source. */
const CDEP_9080_PRESIDING =
  'domnul Sorin-Mihai Grindeanu, preşedintele Camerei Deputaţilor, şi domnul Mircea Abrudean, preşedintele Senatului, asistaţi de doamna Silvia-Claudia Mihalcea, s'
const CDEP_9080_OPENING =
  'Şedinţa a început la ora 14.02.\n\nLucrările şedinţei au fost conduse de domnul Sorin-Mihai Grindeanu, preşedintele Camerei Deputaţilor, şi domnul Mircea Abrudean, preşedintele Senatului, asistaţi de doamna Silvia-Claudia Mihalcea, secretar al Camerei Deputaţilor, şi domnul Vasile Blaga, secretar al Senatului.'

describe('sittingChairNames: who conducted, from the transcript’s own words', () => {
  it('reads both parts of a Chamber sitting, though presidingText names only the second (cdep:9095)', () => {
    const names = ['Bogdan-Gruia Ivan', 'Gianina Şerban', 'Derzsi Ákos', 'Verginia Vedinaş']
    expect(sittingChairNames({ presidingText: CDEP_9095_PRESIDING, notes: [CDEP_9095_OPENING, CDEP_9095_PAUSE], names })).toEqual(['Bogdan-Gruia Ivan', 'Gianina Şerban'])
  })

  it('reads the Senate’s presidingText, which has no notes, the stand-in included and the secretary left out', () => {
    const names = ['Mircea Abrudean', 'Mihai Coteț', 'Doina-Elena Federovici', 'Alexandru Nazare']
    expect(sittingChairNames({ presidingText: SENAT_9811_PRESIDING, notes: [], names })).toEqual(['Mircea Abrudean', 'Mihai Coteț'])
  })

  it('keeps the secretaries who spoke out of an old sitting with several chairs (cdep:7188)', () => {
    const names = ['Dinu Giurescu', 'Valeriu Ştefan Zgonea', 'Miron Tudor Mitrea', 'Manuela Mitrea', 'Elena Cătălina Ştefănescu', 'Molnar Zsolt', 'Niculae Mircovici', 'Eugen Nicolicea']
    expect(sittingChairNames({ presidingText: CDEP_7188_PRESIDING, notes: CDEP_7188_NOTES, names })).toEqual(['Dinu Giurescu', 'Valeriu Ştefan Zgonea', 'Miron Tudor Mitrea'])
  })

  it('reads both presidents of a joint sitting, not its secretaries (cdep:9080)', () => {
    const names = ['Sorin-Mihai Grindeanu', 'Mircea Abrudean', 'Silvia-Claudia Mihalcea', 'Vasile Blaga', 'Ilie Bolojan']
    expect(sittingChairNames({ presidingText: CDEP_9080_PRESIDING, notes: [CDEP_9080_OPENING], names })).toEqual(['Sorin-Mihai Grindeanu', 'Mircea Abrudean'])
  })

  it('names nobody when nothing matches, never a guess', () => {
    expect(sittingChairNames({ presidingText: CDEP_9095_PRESIDING, notes: [CDEP_9095_OPENING], names: ['Derzsi Ákos', 'György Attila'] })).toEqual([])
    expect(sittingChairNames({ presidingText: undefined, notes: ['Aplauze.'], names: ['Gianina Şerban'] })).toEqual([])
    // A part of a name is not the name.
    expect(sittingChairNames({ presidingText: CDEP_9095_PRESIDING, notes: [], names: ['Gianina', 'Ana Şerban'] })).toEqual([])
  })
})

let position = 0
function turn(speakerName: string, extra: Partial<ParliamentStenogramSegment> = {}): ParliamentStenogramSegment {
  position += 1
  return ParliamentStenogramSegmentSchema.parse({
    segmentKey: `t:s#${String(position)}`,
    sessionKey: 't:s',
    position,
    kind: 'SPEECH',
    text: 'Text.',
    textChars: 5,
    speakerName,
    speechKey: `t:sp:${String(position)}`,
    sourceUrl: 'https://cdep.ro/steno/1',
    sourceUrlKind: 'exact',
    ...extra,
  })
}
function note(text: string): ParliamentStenogramSegment {
  position += 1
  return ParliamentStenogramSegmentSchema.parse({
    segmentKey: `t:s#${String(position)}`,
    sessionKey: 't:s',
    position,
    kind: 'CONTEXT',
    text,
    textChars: text.length,
    sourceUrl: 'https://cdep.ro/steno/1',
    sourceUrlKind: 'exact',
  })
}

describe('the speakers figure counts people, not printed names', () => {
  it('counts the minister printed twice once (senat:…:9811:0, „Alexandru Nazare")', () => {
    const segments = [
      turn('Mircea Abrudean', { mandateKey: '1:2024:1' }),
      turn('Alexandru Nazare', { speakerResolution: 'NON_MEMBER_CAPACITY' }),
      turn('Alexandru Nazare – ministrul finanțelor', { speakerResolution: 'NON_MEMBER_CAPACITY' }),
      turn('Mircea Abrudean', { mandateKey: '1:2024:1' }),
    ]
    const speakers = buildSittingSpeakers({ segments })
    expect(speakers).toHaveLength(2)
    const nazare = speakers.find((speaker) => speaker.key === 'name:Alexandru Nazare')
    expect(nazare).toMatchObject({ name: 'Alexandru Nazare', names: ['Alexandru Nazare', 'Alexandru Nazare – ministrul finanțelor'], count: 2, guest: true })
    expect(countSittingSpeakers(segments)).toBe(2)
  })

  it('cuts a capacity after a spaced hyphen too, but never inside a hyphenated name (cdep:9080)', () => {
    const segments = [
      turn('Luca-Alexandru Niculescu', { speakerResolution: 'UNRESOLVED' }),
      turn('Luca-Alexandru Niculescu - candidatul desemnat pentru funcţia de prim-ministru', { speakerResolution: 'NON_MEMBER_CAPACITY' }),
      turn('Sorin-Mihai Grindeanu', { mandateKey: '2:2024:1' }),
    ]
    expect(countSittingSpeakers(segments)).toBe(2)
  })

  it('joins the names one mandate was printed under (cdep:7188), the unresolved turns of a resolved name included', () => {
    const segments = [
      turn('Molnar Zsolt', { mandateKey: '2:2012:235' }),
      turn('Zsolt Molnar', { mandateKey: '2:2012:235' }),
      turn('Elena Cătălina Ştefănescu', { mandateKey: '2:2012:362' }),
      turn('Elena Cătălina Ştefănescu', { speakerResolution: 'AMBIGUOUS' }),
      turn('Elena-Cătălina Ştefănescu', { mandateKey: '2:2012:362' }),
    ]
    const speakers = buildSittingSpeakers({ segments })
    expect(speakers).toHaveLength(2)
    expect(speakers.find((speaker) => speaker.mandateKey === '2:2012:362')).toMatchObject({ name: 'Elena Cătălina Ştefănescu', count: 3 })
  })

  it('keeps two unresolved people apart and counts every turn once (cdep:9095)', () => {
    const segments = [turn('Derzsi Ákos', { speakerResolution: 'UNRESOLVED' }), turn('György Attila', { speakerResolution: 'UNRESOLVED' }), turn('Gianina Şerban', { mandateKey: '2:2024:9' })]
    expect(countSittingSpeakers(segments)).toBe(3)
    expect(buildSittingSpeakers({ segments }).reduce((sum, speaker) => sum + speaker.count, 0)).toBe(3)
  })

  it('ignores a turn with no printed name and a block with no key', () => {
    const segments = [turn(''), turn('Ana Pop', { speechKey: undefined })]
    expect(countSittingSpeakers(segments)).toBe(0)
  })

  it('marks the chairs named in the notes', () => {
    const segments = [note(CDEP_9095_OPENING), turn('Bogdan-Gruia Ivan', { mandateKey: '2:2024:1' }), turn('Derzsi Ákos'), turn('Gianina Şerban', { mandateKey: '2:2024:2' })]
    const speakers = sittingSpeakers({ session: { presidingText: CDEP_9095_PRESIDING }, segments })
    expect(speakers.filter((speaker) => speaker.chair).map((speaker) => speaker.name)).toEqual(['Bogdan-Gruia Ivan', 'Gianina Şerban'])
  })
})

describe('the course of the sitting, from its notes', () => {
  it('classifies the start, a pause, a change of chair and the end, with the printed times', () => {
    expect(momentKindOf(CDEP_9095_OPENING)).toBe('start')
    expect(momentKindOf(CDEP_9095_PAUSE)).toBe('pause')
    expect(momentKindOf(CDEP_7188_NOTES[3] ?? '')).toBe('chair')
    expect(momentKindOf('Şedinţa s-a încheiat la ora 17.17.')).toBe('end')
    expect(momentKindOf('Aplauze.')).toBeUndefined()
    const segments = [note(CDEP_9095_OPENING), turn('A B'), note(CDEP_9095_PAUSE), note('Şedinţa s-a încheiat la ora 17.17.')]
    expect(buildSittingMoments({ segments, session: { startTimeText: '16.01', endTimeText: '17.17' } }).map((moment) => [moment.kind, moment.time])).toEqual([
      ['start', '16.01'],
      ['pause', undefined],
      ['end', '17.17'],
    ])
  })
})

describe('the extra reads', () => {
  const speakers = (keys: readonly string[]) => buildSittingSpeakers({ segments: keys.map((mandateKey, index) => turn(`Nume ${String(index)}`, { mandateKey })) })

  it('reads the roster of the sitting’s own chamber only, and none for an older legislature', () => {
    expect(rosterChambersFor({ chamber: 'camera_deputatilor', speakers: speakers(['2:2024:1', '1:2024:4']), legislature: '2024' })).toEqual(['camera'])
    expect(rosterChambersFor({ chamber: 'senat', speakers: speakers(['1:2024:4']), legislature: '2024' })).toEqual(['senat'])
    expect(rosterChambersFor({ chamber: 'camera_deputatilor', speakers: speakers(['2:2012:362']), legislature: '2024' })).toEqual([])
  })

  it('reads, for a joint sitting, the roster of each chamber whose members spoke', () => {
    expect(rosterChambersFor({ chamber: 'comun', speakers: speakers(['2:2024:1', '1:2024:4']), legislature: '2024' })).toEqual(['camera', 'senat'])
    expect(rosterChambersFor({ chamber: 'comun', speakers: speakers(['2:2024:1']), legislature: '2024' })).toEqual(['camera'])
  })

  it('shows the votes figure only from a counted, non-zero total', () => {
    expect(dayVotesFigure({ total: 2, totalEstimated: false })).toBe(2)
    expect(dayVotesFigure({ total: 2 })).toBe(2)
    expect(dayVotesFigure({ total: 10000, totalEstimated: true })).toBeUndefined()
    expect(dayVotesFigure({ total: 0 })).toBeUndefined()
    expect(dayVotesFigure(undefined)).toBeUndefined()
  })

  it('puts the day’s votes by their printed hour, not by our own count, and claims no order where one has none', () => {
    const vote = (voteId: string, divisionNumber: number, clock?: string) => ({ voteId, divisionNumber, ...(clock ? { heldAtSourceText: `09.12.2026 ${clock}` } : {}) }) as unknown as ParliamentVoteSummary
    // As served on 9 December 2026: the third vote by our count was the first one held; two votes share a minute.
    const camera = [vote('e', 5, '11:35'), vote('d', 4, '11:35'), vote('a', 3, '10:18'), vote('c', 2, '10:36'), vote('b', 1, '10:35')]
    expect(dayVotesShown({ votes: camera, total: 5 }).list.map((row) => row.voteId)).toEqual(['a', 'b', 'c', 'd', 'e'])
    const senate = [vote('x', 2), vote('y', 1)]
    expect(dayVotesShown({ votes: senate, total: 2 }).list.map((row) => row.voteId)).toEqual(['x', 'y'])
  })

  it('puts the day’s votes in the order held only when the page holds the whole day', () => {
    const vote = (voteId: string, clock: string) => ({ voteId, heldAtSourceText: `09.12.2026 ${clock}` }) as unknown as ParliamentVoteSummary
    const served = [vote('c', '12:03'), vote('a', '12:01'), vote('b', '12:02')]
    const whole = dayVotesShown({ votes: served, total: 3 })
    expect(whole.complete).toBe(true)
    expect(whole.list.map((row) => row.voteId)).toEqual(['a', 'b', 'c'])
    // A first page of a longer day keeps the register's order: its rows are not „the day's first".
    const partial = dayVotesShown({ votes: served, total: 60 })
    expect(partial.complete).toBe(false)
    expect(partial.list.map((row) => row.voteId)).toEqual(['c', 'a', 'b'])
    expect(dayVotesShown({ votes: served, total: 3, totalEstimated: true }).complete).toBe(false)
    expect(dayVotesShown({ votes: served }).complete).toBe(false)
    expect(dayVotesShown({ votes: [], total: 0 })).toEqual({ list: [], complete: true })
    expect(dayVotesShown(undefined)).toEqual({ list: [], complete: false })
  })

  it('takes the Chamber’s plan for the day as a candidate unless its sitting names this stenogram', () => {
    const agendas = [
      {
        agendaKey: 'a1',
        itemCount: 86,
        sittings: [
          { date: '2026-12-07', chamber: 'camera_deputatilor', stenogramSessionKey: null },
          { date: '2026-12-09', chamber: 'camera_deputatilor', stenogramSessionKey: null },
        ],
      },
    ] as unknown as Parameters<typeof plannedAgendaFor>[0]['agendas']
    expect(plannedAgendaFor({ agendas, date: '2026-12-07', sessionKey: 'cdep:9095' })).toEqual({ agendaKey: 'a1', days: ['2026-12-07', '2026-12-09'], itemCount: 86, link: 'candidate' })
    expect(plannedAgendaFor({ agendas, date: '2026-12-08', sessionKey: 'cdep:9095' })).toBeUndefined()
  })

  it('leaves a plan linked to another sitting of the day to that sitting', () => {
    const agendas = [
      { agendaKey: 'a1', title: 'Ordinea de zi pentru sedinţa Camerei Deputaţilor', itemCount: 12, sittings: [{ date: '2026-12-07', chamber: 'camera_deputatilor', stenogramSessionKey: 'cdep:9094' }] },
    ] as unknown as Parameters<typeof plannedAgendaFor>[0]['agendas']
    expect(plannedAgendaFor({ agendas, date: '2026-12-07', sessionKey: 'cdep:9094' })).toMatchObject({ agendaKey: 'a1', link: 'exact' })
    expect(plannedAgendaFor({ agendas, date: '2026-12-07', sessionKey: 'cdep:9095' })).toBeUndefined()
  })

  it('does not offer a joint plan to a Chamber sitting, nor a Chamber plan to a joint one', () => {
    const agendas = [
      { agendaKey: 'j1', title: 'Ordinea de zi pentru sedinţa comună a Camerei Deputaţilor şi Senatului', itemCount: 3, sittings: [{ date: '2026-12-07', chamber: 'camera_deputatilor', stenogramSessionKey: null }] },
    ] as unknown as Parameters<typeof plannedAgendaFor>[0]['agendas']
    expect(plannedAgendaFor({ agendas, date: '2026-12-07', sessionKey: 'cdep:9095' })).toBeUndefined()
    expect(plannedAgendaFor({ agendas, date: '2026-12-07', sessionKey: 'cdep:9096', joint: true })).toMatchObject({ agendaKey: 'j1', link: 'candidate' })
  })
})

describe('the sitting’s name and day, in a fixed zone', () => {
  it('builds the name from the served date and chamber, never the served title', () => {
    expect(sittingHeadingMessage('camera_deputatilor', formatSittingHeadingDay('2026-12-07', 'ro'))).toBe('Ședința Camerei Deputaților din 7 decembrie 2026')
    expect(sittingHeadingMessage('senat', formatSittingHeadingDay('2026-11-11', 'ro'))).toBe('Ședința Senatului din 11 noiembrie 2026')
    expect(sittingHeadingMessage('comun', formatSittingHeadingDay('2005-11-24', 'ro'))).toBe('Ședința comună a Camerei Deputaților și Senatului din 24 noiembrie 2005')
    expect(sittingHeadingMessage('senat', formatSittingHeadingDay(undefined, 'ro'))).toBe('Ședința Senatului, fără dată în sursă')
  })

  it('formats the day and the weekday the same in every time zone', () => {
    expect(formatSittingHeadingDay('2026-12-07', 'en')).toBe('7 December 2026')
    expect(formatSittingHeadingDay('2026-12-7', 'ro')).toBeUndefined()
    expect(weekdayOf('2026-12-07', 'ro')).toBe('luni')
    expect(weekdayOf(undefined, 'ro')).toBeUndefined()
  })
})

describe('listOf', () => {
  it('joins names as „A, B și C", without Intl.ListFormat (not in the app’s lib)', () => {
    expect(listOf([])).toBe('')
    expect(listOf(['Ivan'])).toBe('Ivan')
    expect(listOf(['Ivan', 'Șerban'])).toBe('Ivan și Șerban')
    expect(listOf(['Giurescu', 'Zgonea', 'Mitrea'])).toBe('Giurescu, Zgonea și Mitrea')
  })
})
