import type { ReactNode } from 'react'
import { expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@/test/test-utils'
import type { MapPageData } from '../hooks/use-map-page-data'
import { MapPageTable } from './map-page-table'

vi.mock('@tanstack/react-router', () => ({ Link: ({ children }: { readonly children: ReactNode }) => <a href="/">{children}</a> }))

const uats = { type: 'FeatureCollection', features: [{ type: 'Feature', geometry: null, properties: { natcode: '1017', name: 'Alba Iulia', countyMn: 'AB' } }] } as unknown as MapPageData['uats']
const data: MapPageData = { uats, counties: undefined, labels: undefined, figures: new Map([['1017', { income: 100, expenses: 80 }]]), outsideMap: 0, failed: false, tableFailed: false, retry: () => {}, retryTable: () => {} }

/** The figures a phone shows: the columns that are not kept for wider screens. */
const phoneFigures = () => screen.getAllByRole('columnheader', { hidden: true }).slice(2).filter((head) => !head.className.includes('hidden')).map((head) => head.textContent)

it('keeps the picked map’s figure on a phone when the rows are sorted by name', () => {
  render(<MapPageTable data={data} measureId="income" basis="total" level="uat" locale="ro" year="2025" />)
  expect(phoneFigures()).toEqual(['Venituri', 'Sold, % din venituri'])
  fireEvent.click(screen.getByRole('button', { name: /Localitate/ }))
  expect(phoneFigures()).toEqual(['Venituri', 'Sold, % din venituri'])
})
