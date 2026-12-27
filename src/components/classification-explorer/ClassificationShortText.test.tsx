import type { ReactNode } from 'react'
import { existsSync, readdirSync } from 'node:fs'
import { i18n } from '@lingui/core'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createTestQueryClient, render, screen, waitFor } from '@/test/test-utils'
import economic from '@/assets/economic-classifications-general-ro.json'
import functional from '@/assets/functional-classifications-general-ro.json'
import type { ClassificationType } from '@/types/classification-explorer'
import { buildClassificationTree, classificationHierarchy, getAllClassifications } from '@/lib/classification-explorer-utils'
import { ClassificationShortText, ClassificationShortTextOfCode } from './ClassificationShortText'

const language = vi.hoisted(() => ({ link: undefined as { readonly lang: 'en' } | undefined }))
vi.mock('@/lib/hooks/use-link-language', () => ({ useLinkLanguage: () => language.link }))
vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to, search }: { readonly children: ReactNode; readonly to: string; readonly search?: { readonly lang?: string } }) => <a href={search?.lang ? `${to}?lang=${search.lang}` : to}>{children}</a>,
}))
/** The API's list: some names of the site's own again, without diacritics, and the codes only it holds. */
const FROM_API = {
  functional: [
    { code: '65', name: 'Invatamant' },
    { code: '65.06.01', name: 'Învatamânt universitar' },
    { code: '65.06.02', name: 'Învatamânt postuniversitar' },
    { code: '72.09.01', name: 'Alte servicii' },
  ],
  economic: [
    { code: '20', name: 'TITLUL II BUNURI SI SERVICII' },
    { code: '20.04.01', name: 'Medicamente' },
    { code: '20.04.02', name: 'Materiale sanitare' },
  ],
}
vi.mock('@/lib/api/labels', () => ({ getAllFunctionalClassifications: async () => FROM_API.functional, getAllEconomicClassifications: async () => FROM_API.economic }))

const clean = (element: Element | null) => element?.textContent?.replace(/\s+/gu, ' ').trim()
const read = (container: Element) => ({ said: [...container.querySelectorAll('h1, h3, p, li')].map(clean), links: [...container.querySelectorAll('a')].map((link) => link.getAttribute('href')) })
async function textOf(type: ClassificationType, code: string) {
  const queryClient = createTestQueryClient()
  const { container } = render(<ClassificationShortTextOfCode type={type} code={code} />, { queryClient })
  await waitFor(() => expect(queryClient.getQueryState(['native-classifications', type])?.status).toBe('success'))
  await waitFor(() => expect(screen.getByRole('heading')).toBeInTheDocument())
  return read(container)
}

const SPENDING = 'Cod din clasificația funcțională a bugetelor publice, la cheltuieli.'
const REVENUE = 'Cod din clasificația funcțională a bugetelor publice, la venituri.'
const ECONOMIC = 'Cod din clasificația economică a bugetelor publice.'

describe('what the official lists say of a code', () => {
  beforeEach(() => {
    ;(i18n as { locale: string }).locale = 'ro'
  })
  afterEach(() => {
    language.link = undefined
  })

  it.each([
    ['functional', '65.06', ['65.06 Învățământ superior', SPENDING, 'Face parte din 65 Învățământ.', 'Cuprinde:', '65.06.01 Învatamânt universitar', '65.06.02 Învatamânt postuniversitar']],
    ['functional', '03.02', ['03.02 Impozit pe venituri din salarii', REVENUE, 'Face parte din 03 Impozit pe venit.']],
    ['economic', '20.04', ['20.04 Medicamente si materiale sanitare', ECONOMIC, 'Face parte din 20 Bunuri si servicii.', 'Cuprinde:', '20.04.01 Medicamente', '20.04.02 Materiale sanitare']],
    ['economic', '57.02', ['57.02 Ajutoare sociale', ECONOMIC, 'Face parte din 57 Asistenta sociala.']],
  ] as const)('%s %s: its name, its list, what it belongs to and what it contains', async (type, code, said) => {
    expect((await textOf(type, code)).said).toEqual(said)
  })

  it('names the first codes of many, and counts them all', async () => {
    const { said, links } = await textOf('functional', '03')
    expect(said.slice(0, 4)).toEqual(['03 Impozit pe venit', REVENUE, 'Cuprinde 29 de coduri. Primele sunt:', '03.01 Impozit pe venituri din activități independente'])
    expect(links).toEqual(['03.01', '03.02', '03.03', '03.04', '03.05'].map((code) => `/classifications/functional/${code}`))
  })

  it('on the code\'s own page, which shows both beside it, says neither what it belongs to nor what it contains', () => {
    const tree = buildClassificationTree(getAllClassifications('functional', 'ro'))
    const { said, links } = read(render(<ClassificationShortText type="functional" code="65" hierarchy={classificationHierarchy({ tree, code: '65' })} isOnItsPage />).container)
    expect(said).toEqual(['65 Învățământ', SPENDING])
    expect(links).toEqual([])
    expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument()
  })

  it('a code no list holds, or none names, has its number alone', async () => {
    expect((await textOf('functional', '99.98')).said).toEqual(['99.98'])
  })
  it('… nor does a level the lists only pass through', async () => {
    expect((await textOf('functional', '72.09')).said).toEqual(['72.09'])
  })

  it('00 has its name alone: it says that a sum has no code, and is none itself', () => {
    const tree = buildClassificationTree(getAllClassifications('economic', 'ro'))
    expect(read(render(<ClassificationShortText type="economic" code="00" hierarchy={classificationHierarchy({ tree, code: '00' })} isOnItsPage />).container).said).toEqual(['00 Fără clasificație economică'])
  })

  it('a name does not repeat its number', async () => {
    expect((await textOf('economic', '70')).said[0]).toBe('70 cheltuieli de capital (70=71+72+75)')
  })

  it('an English page has the English names, and its links stay English', async () => {
    ;(i18n as { locale: string }).locale = 'en'
    language.link = { lang: 'en' }
    const { said, links } = await textOf('functional', '65.06')
    expect(said[0]).toBe('65.06 Higher education')
    expect(said[2]).toContain('65 Education')
    expect(links[0]).toBe('/classifications/functional/65?lang=en')
  })
})

type Listed = { readonly code?: string; readonly description: string; readonly children?: readonly Listed[] }
const codesUnder = (nodes: readonly Listed[]): readonly string[] => nodes.flatMap(({ code, children = [] }) => [...(code ? [code] : []), ...codesUnder(children)])

it('a code is revenue or spending by its number as the lists file it', () => {
  const [revenue, spending, ...rest] = functional as readonly Listed[]
  expect([revenue?.description, spending?.description, rest]).toEqual(['TOTAL VENITURI', 'TOTAL CHELTUIELI', []])
  expect(codesUnder([revenue!]).filter((code) => Number(code.slice(0, 2)) >= 50)).toEqual([])
  expect(codesUnder([spending!]).filter((code) => Number(code.slice(0, 2)) < 50)).toEqual([])
  expect((economic as readonly Listed[]).map(({ description }) => description)).toEqual(['TOTAL CHELTUIELI'])
})

it('no explanation stands in the public folder: they wait in docs/classification-texts', () => {
  const folder = 'public/assets/text'
  expect(existsSync(folder) ? readdirSync(folder, { recursive: true }) : []).toEqual([])
})
