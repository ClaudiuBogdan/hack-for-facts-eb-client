/**
 * Integration tests for the Stenograme list (design B, 9 Dec 2026): the sittings as a journal by day, the
 * interventions under their sitting, the calendar behind its button, the honest search depth, the speaker found as a
 * person across legislatures (`persoana`), and the speech detail route.
 *
 * Route: /parlament/stenograme (list), /parlament/stenograme/$speechKey (detail)
 * GraphQL is mocked (fixtures under tests/fixtures/parliament-speeches-flow/).
 * The sittings fire `ParliamentStenogramSessions` (`ParliamentStenogramSessionSearch` under a text search); the interventions `ParliamentSpeeches`, under a text
 * search `ParliamentSpeechSearch` first; the calendar, once opened,
 * `ParliamentSpeechActivity`. The speaker search fires `StenogrameSpeakerSearch` then `StenogrameSpeakerMandates`; a
 * `persoana` in the address is read by `StenogramePerson`; a `vorbitor` chip by `ParliamentMember`. The detail route
 * first asks `ParliamentSpeechContext`, then falls back to `ParliamentSpeech` when the context is null. Filtered
 * variants are keyed by exact `filter`/`q` variables, most specific first; unfiltered fallbacks are registered last.
 */

import { test, expect } from '../utils/integration-base'
import { waitForPageReady } from '../utils/test-helpers'
import type { MockApiFixture } from '../utils/types'

const SITTINGS = '/parlament/stenograme'
const ROUTE = '/parlament/stenograme?an=2026&view=interventii'
const DAY_CELL = 'button[aria-label*="20 martie 2026"]:visible'
const SPEAKER = '1:2024:79'
const PERSON = '900001'
const PERSON_MANDATES = ['1:2024:79', '2:2016:12']

async function setupMocks(mockApi: MockApiFixture): Promise<void> {
  // The calendar's aggregate — q variant first, default last.
  await mockApi.mockGraphQL('ParliamentSpeechActivity', 'activity-q', {
    variables: { q: 'buget' },
  })
  await mockApi.mockGraphQL('ParliamentSpeechActivity', 'activity')

  // The sittings: a text search the server cannot run, one it answers, a person's sittings, then every sitting.
  await mockApi.mockGraphQL('ParliamentStenogramSessionSearch', 'sessions-q-unavailable', { variables: { q: 'buget' } })
  await mockApi.mockGraphQL('ParliamentStenogramSessionSearch', 'sessions-search', { variables: { q: 'bani descentralizare' } })
  await mockApi.mockGraphQL('ParliamentStenogramSessions', 'sessions-person', {
    variables: { filter: { mandateKey: { in: PERSON_MANDATES } } },
  })
  await mockApi.mockGraphQL('ParliamentStenogramSessions', 'sessions')

  // The ranked search answers one text; for the others the API does not have it, and the list by year keeps its own.
  await mockApi.mockGraphQL('ParliamentSpeechSearch', 'speech-search', { variables: { q: 'bani descentralizare' } })
  await mockApi.mockGraphQL('ParliamentSpeechSearch', 'speech-search-missing')

  // The interventions — most-specific variants first, year-window default last.
  await mockApi.mockGraphQL('ParliamentSpeeches', 'speeches-speaker-q', {
    variables: { filter: { mandateKey: { eq: SPEAKER } }, q: 'buget' },
  })
  await mockApi.mockGraphQL('ParliamentSpeeches', 'speeches-person', {
    variables: { filter: { mandateKey: { in: PERSON_MANDATES } } },
  })
  await mockApi.mockGraphQL('ParliamentSpeeches', 'speeches-day', {
    variables: { filter: { spokenAt: { gte: '2026-03-20', lte: '2026-03-20' } } },
  })
  await mockApi.mockGraphQL('ParliamentSpeeches', 'speeches-q', {
    variables: { q: 'buget' },
  })
  await mockApi.mockGraphQL('ParliamentSpeeches', 'speeches')

  // The speaker as a person across legislatures.
  await mockApi.mockGraphQL('StenogrameSpeakerSearch', 'speaker-search')
  await mockApi.mockGraphQL('StenogrameSpeakerMandates', 'speaker-mandates')
  await mockApi.mockGraphQL('StenogramePerson', 'person')

  // Detail route + the mandate speaker's chip.
  await mockApi.mockGraphQL('ParliamentSpeechContext', 'speech-context-empty')
  await mockApi.mockGraphQL('ParliamentSpeech', 'speech-detail')
  await mockApi.mockGraphQL('ParliamentMembers', 'members')
  await mockApi.mockGraphQL('ParliamentMember', 'member')

  // The groups and the data's date (TEST-001): the dev API's answers of 2026-11-25. The current groups first: the
  // matcher compares only the keys it is given.
  for (const [chamber, name] of [['camera_deputatilor', 'cdep'], ['senat', 'senat']] as const) {
    await mockApi.mockGraphQL('ParliamentGroups', `groups-${name}-current`, { variables: { legislature: '2024', chamber, current: true } })
    await mockApi.mockGraphQL('ParliamentGroups', `groups-${name}`, { variables: { legislature: '2024', chamber } })
  }
  await mockApi.mockGraphQL('ParliamentDataFreshness', 'data-freshness')

  // Where each chamber's transcripts and votes stop: the Senate's transcripts are late, the Chamber's are not.
  await mockApi.mockGraphQL('ParliamentTranscriptReach', 'transcript-reach')
}

test.describe('Stenograme — journal by day, interventions, honest search', () => {
  test.beforeEach(async ({ mockApi }) => {
    await setupMocks(mockApi)
  })

  test('opens on the sittings as a journal: one day per row, the assemblies as columns, a joint sitting once', async ({ page }) => {
    await page.goto(SITTINGS)
    await waitForPageReady(page)

    await expect(page.locator('[data-steno-count]')).toContainText('4 ședințe', { timeout: 15000 })
    // The list sits under the Parliament section bar, its own entry current.
    await expect(page.getByRole('navigation', { name: 'Secțiunile Parlamentului' }).getByRole('link', { name: 'Stenograme' })).toHaveAttribute('aria-current', 'page')

    const journal = page.locator('[data-steno-journal]')
    for (const head of ['Ziua', 'Camera Deputaților', 'Senat', 'Camerele reunite']) {
      await expect(journal.getByRole('columnheader', { name: head })).toBeVisible()
    }
    // 25 November holds two sittings on one row: the Chamber's and the joint one.
    await expect(journal.getByRole('rowheader', { name: /25/ })).toHaveCount(1)
    await expect(journal.locator('[data-steno-row]')).toHaveCount(4)
    // The joint sitting is served once, with a quiet way to the other chamber's capture.
    await expect(journal.locator('[data-steno-alternates]')).toContainText('Altă captură a ședinței')
    await expect(journal.locator('[data-steno-alternates]').getByRole('link')).toHaveAttribute('href', /cdep%3Asitting%3A9002|cdep:sitting:9002/)
    // A sitting with no published date is said so once, in its heading.
    await expect(journal.getByText('Fără dată publicată în sursă')).toHaveCount(1)
    // The default view writes nothing into the address (page one stays indexable).
    expect(new URL(page.url()).search).toBe('')
  })

  test("says where a chamber's transcripts stop, on the lists that show that chamber", async ({ page }) => {
    await page.goto(SITTINGS)
    await waitForPageReady(page)
    const note = page.locator('[data-transcript-gap]')
    await expect(note).toHaveCount(1, { timeout: 15000 })
    await expect(note).toHaveText('Cea mai nouă stenogramă a Senatului pe care o avem este din 16 noiembrie 2026. Senatul a votat și după aceea, ultima dată pe 21 decembrie.')

    await page.goto(`${SITTINGS}?camera=camera`)
    await waitForPageReady(page)
    await expect(page.locator('[data-steno-count]')).toContainText('ședințe', { timeout: 15000 })
    await expect(note).toHaveCount(0)
  })

  test('a text search the sittings cannot run says so, and carries the words to the interventions', async ({ page }) => {
    await page.goto(`${SITTINGS}?q=buget`)
    await waitForPageReady(page)

    await expect(page.getByRole('alert')).toContainText('nu a putut fi căutată după text', { timeout: 15000 })
    await page.getByRole('link', { name: 'Caută „buget” în intervenții' }).click()

    await expect.poll(() => new URL(page.url()).searchParams.get('view')).toBe('interventii')
    expect(new URL(page.url()).searchParams.get('q')).toBe('buget')
    await expect(page.locator('[data-steno-count]')).toContainText('7 intervenții', { timeout: 15000 })
  })

  test('a text search lists the sittings best match first, each with the speech that matches', async ({ page }) => {
    await page.goto(`${SITTINGS}?q=bani+descentralizare`)
    await waitForPageReady(page)

    const list = page.getByRole('list', { name: 'Ședințele găsite, cele mai potrivite primele' })
    await expect(list.getByRole('heading')).toHaveText(['marți, 18 martie 2008', 'miercuri, 25 noiembrie 2026'], { timeout: 15000 })
    await expect(page.locator('[data-steno-count]')).toHaveText('Cele mai potrivite ședințe primele · căutare actualizată la 22 decembrie 2026')
    await expect(page.locator('[data-steno-journal]')).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Calendar' })).toHaveCount(0)
    const best = list.locator('a:has([data-steno-excerpt])').first()
    await expect(best.locator('mark')).toHaveText(['Descentralizare', 'bani'])
    expect(new URL((await best.getAttribute('href')) ?? '', page.url()).searchParams.get('interventie')).toBe('canon:cdep:sitting:6463#00054')

    // The same words in the interventions: the best speeches of every year.
    await page.getByRole('link', { name: 'Intervenții', exact: true }).click()
    const speeches = page.getByRole('list', { name: 'Intervențiile găsite, cele mai potrivite primele' })
    await expect(speeches.getByRole('listitem')).toHaveCount(2, { timeout: 15000 })
    await expect(speeches.getByRole('listitem').first()).toContainText('18 martie 2008')
    await expect(page.locator('[data-steno-depth]')).toHaveCount(0)

    // Without the words, the journal by day is back.
    await page.goto(SITTINGS)
    await expect(page.locator('[data-steno-journal]')).toBeVisible({ timeout: 15000 })
  })

  test('lists the interventions under their sitting, with the speaker and the text as links', async ({ page }) => {
    await page.goto(ROUTE)
    await waitForPageReady(page)

    await expect(page.locator('[data-steno-count]')).toContainText('120 de intervenții', { timeout: 15000 })
    await expect(page.getByRole('heading', { name: /13 mai 2026/ })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Luminiţa Păucean-Fernandes' }).first()).toBeVisible()
    // A speaker the source names only by office is printed, not linked.
    await expect(page.getByText('Domnul Prim-Ministru', { exact: true })).toBeVisible()
    // The calendar waits behind its button.
    await expect(page.locator(DAY_CELL)).toHaveCount(0)
  })

  test('the calendar opens on demand; a day writes from/to (+ keeps an) and narrows the list', async ({ page }) => {
    await page.goto(ROUTE)
    await waitForPageReady(page)
    await expect(page.locator('[data-steno-count]')).toContainText('120 de intervenții', { timeout: 15000 })

    await page.getByRole('button', { name: 'Calendar' }).click()
    await page.getByRole('combobox', { name: 'Perioada afișată' }).click()
    await page.getByRole('option', { name: '2026', exact: true }).click()
    await expect(page.locator(DAY_CELL).first()).toBeVisible({ timeout: 15000 })
    await page.locator(DAY_CELL).first().click()

    await expect
      .poll(() => {
        const params = new URL(page.url()).searchParams
        return `${params.get('from')}|${params.get('to')}|${params.get('an')}`
      })
      .toBe('2026-03-20|2026-03-20|2026')
    await expect(page.locator('[data-steno-count]')).toContainText('5 intervenții', { timeout: 15000 })
  })

  test('typing in the debounced search auto-applies and says how deep it searched', async ({ page }) => {
    await page.goto(ROUTE)
    await waitForPageReady(page)
    await expect(page.locator('[data-steno-count]')).toContainText('120 de intervenții', { timeout: 15000 })

    await page.locator('[data-steno-search]:visible').fill('buget')

    // No submit button: the URL updates after the 300ms debounce.
    await expect.poll(() => new URL(page.url()).searchParams.get('q')).toBe('buget')
    // Unbounded (year-wide) search → titles and summaries only, said plainly, with the step to the full text.
    const note = page.locator('[data-steno-depth]')
    await expect(note).toContainText('titlurile și rezumatele', { timeout: 15000 })
    await expect(note.getByRole('link', { name: /caută în ultimele 3 luni din 2026/ })).toBeVisible()
    await expect(page.locator('[data-steno-count]')).toContainText('7 intervenții', { timeout: 15000 })
    await page.screenshot({ path: 'tmp/shots/parliament-stenograme-list.png', fullPage: true })
  })

  test('a mandate speaker (`vorbitor`) still works: full-text depth and the named chip', async ({ page }) => {
    await page.goto(`${ROUTE}&vorbitor=${encodeURIComponent(SPEAKER)}&q=buget`)
    await waitForPageReady(page)

    await expect(page.locator('[data-steno-depth]')).toContainText('textul integral', { timeout: 15000 })
    await expect(page.locator('[data-steno-chips]')).toContainText('Vorbitor:', { timeout: 15000 })
    await expect(page.locator('[data-steno-count]')).toContainText('3 intervenții', { timeout: 15000 })
  })

  test('finding a speaker as a person writes `persoana` and reads every mandate they held', async ({ page }) => {
    await page.goto(ROUTE)
    await waitForPageReady(page)
    await expect(page.locator('[data-steno-count]')).toContainText('120 de intervenții', { timeout: 15000 })

    await page.getByRole('button', { name: /Filtre/ }).first().click()
    await page.getByRole('combobox', { name: 'Vorbitor' }).fill('Păucean')
    // Namesakes are told apart by their chambers and legislatures.
    await page.getByRole('option', { name: /Senat 2024 · Camera Deputaților 2016/ }).click()

    await expect.poll(() => new URL(page.url()).searchParams.get('persoana')).toBe(PERSON)
    expect(new URL(page.url()).searchParams.get('vorbitor')).toBeNull()
    await page.keyboard.press('Escape')
    await expect(page.locator('[data-steno-count]')).toContainText('4 intervenții, din toți anii', { timeout: 15000 })
    await expect(page.locator('[data-steno-chips]')).toContainText('Păucean-Fernandes Luminiţa')
  })

  test('a person in the address reads their sittings across legislatures', async ({ page }) => {
    await page.goto(`${SITTINGS}?persoana=${PERSON}`)
    await waitForPageReady(page)

    await expect(page.locator('[data-steno-count]')).toContainText('2 ședințe', { timeout: 15000 })
    await expect(page.locator('[data-steno-chips]')).toContainText('Păucean-Fernandes Luminiţa')
  })

  test('the row text opens the shareable speech detail page', async ({ page }) => {
    await page.goto(ROUTE)
    await waitForPageReady(page)
    await expect(page.locator('[data-steno-count]')).toContainText('120 de intervenții', { timeout: 15000 })

    await page.getByRole('link', { name: 'Dezbatere despre bugetul educației naționale.' }).click()

    await expect(page).toHaveURL(/\/parlament\/stenograme\/cdep%3Aseg%3A1/)
    await expect(page.getByText('Transcrierea completă')).toBeVisible({ timeout: 15000 })
    await expect(page.getByText(/Dezbatere despre bugetul educației naționale, pe larg\./)).toBeVisible()
    await expect(page.getByRole('link', { name: /Vezi în stenograma oficială/ })).toBeVisible()
    await page.screenshot({ path: 'tmp/shots/parliament-speech-detail.png', fullPage: true })
  })

  test('a direct deep-link to a colon-bearing speechKey resolves', async ({ page }) => {
    // Real keys are `cdep:<segment_key>` / `senat:<speech_key>` — the param must
    // survive URL encoding when the page is opened cold, not just via a Link.
    await page.goto(`/parlament/stenograme/${encodeURIComponent('cdep:seg:1')}`)
    await waitForPageReady(page)

    await expect(page.getByText('Transcrierea completă')).toBeVisible({ timeout: 15000 })
    await expect(page.getByText(/Dezbatere despre bugetul educației naționale, pe larg\./)).toBeVisible()
    // A record page: the way back „Acasă / Parlament / Stenograme / …" in place of the old head and tabs, one h1.
    await expect(page.getByRole('navigation', { name: 'Ești aici' }).getByRole('link', { name: 'Stenograme' })).toHaveAttribute('href', '/parlament/stenograme')
    await expect(page.locator('main').getByRole('heading', { level: 1 })).toHaveCount(1)
  })
})
