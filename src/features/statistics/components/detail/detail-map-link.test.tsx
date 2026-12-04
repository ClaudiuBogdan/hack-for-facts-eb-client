import { i18n } from '@lingui/core'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { TooltipProvider } from '@/components/ui/tooltip'
import { consumeMapCloneHandoff } from '@/features/advanced-map-analytics/store/map-clone-handoff'
import type { DetailMapOptions } from '../../lib/detail-map-link'
import { DetailMapLink } from './detail-map-link'

const navigate = vi.fn()
vi.mock('@tanstack/react-router', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@tanstack/react-router')>()),
  useNavigate: () => navigate,
}))

const options: DetailMapOptions = {
  datasetCode: 'POP107D',
  title: 'Populația după domiciliu',
  unit: 'persoane',
  unitCode: '9685',
  periodicity: 'ANNUAL',
  classificationSelections: { D1: ['107'] },
  mapViewType: 'UAT',
}

const renderLink = (value: DetailMapOptions | null) =>
  render(
    <TooltipProvider>
      <DetailMapLink options={value} />
    </TooltipProvider>,
  )

describe('the dataset page’s map button', () => {
  beforeEach(() => {
    navigate.mockReset()
    sessionStorage.clear()
  })

  it('is absent for a set that cannot be mapped', () => {
    renderLink(null)
    expect(screen.queryByTestId('ins-detail-map-link')).toBeNull()
  })

  it('names the whole action and opens the map editor with the selection handed over', async () => {
    renderLink(options)
    await userEvent.click(screen.getByRole('button', { name: 'Deschide setul pe o hartă a localităților' }))
    expect(navigate).toHaveBeenCalledTimes(1)
    const [{ to, search }] = navigate.mock.calls[0] as [{ to: string; search: { cloneRef: string } }]
    expect(to).toBe('/maps/editor/new')
    const handed = consumeMapCloneHandoff(search.cloneRef)
    expect(handed?.mapState).toMatchObject({ mapViewType: 'UAT', activeView: 'map' })
    expect(handed?.mapState.series[0]).toMatchObject({ type: 'ins-series', datasetCode: 'POP107D', unitCodes: ['9685'], classificationSelections: { D1: ['107'] } })
  })

  it('opens the county map for a set published by county only', async () => {
    renderLink({ ...options, mapViewType: 'County' })
    await userEvent.click(screen.getByRole('button', { name: 'Deschide setul pe o hartă a județelor' }))
    const [{ search }] = navigate.mock.calls[0] as [{ search: { cloneRef: string; lang?: string } }]
    // The editor opens in the page's language: English only when the page is English (its address says so).
    expect(search.lang).toBe(i18n.locale === 'en' ? 'en' : undefined)
    expect(consumeMapCloneHandoff(search.cloneRef)?.mapState).toMatchObject({ mapViewType: 'County' })
  })
})
