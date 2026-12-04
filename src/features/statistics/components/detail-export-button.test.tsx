import { beforeEach, describe, expect, it, vi } from 'vitest'
import userEvent from '@testing-library/user-event'
import { render, screen } from '@/test/test-utils'
import { TooltipProvider } from '@/components/ui/tooltip'
import { DetailExportButton } from './detail-export-button'
import {
  sourceDescriptor,
  sourceObservation,
} from '../lib/source-observations.test-fixtures'
import { downloadObservationsCsv } from '../lib/observations-csv'

vi.mock('../lib/observations-csv', async (original) => ({
  ...(await original<typeof import('../lib/observations-csv')>()),
  downloadObservationsCsv: vi.fn(),
}))
vi.mock('sonner', () => ({
  toast: { success: vi.fn(), warning: vi.fn(), error: vi.fn() },
}))
beforeEach(() => vi.clearAllMocks())

describe('complete source export action', () => {
  it('does not download an incomplete inspection preview', async () => {
    render(
      <DetailExportButton
        datasetCode="TEST"
        sourceDescriptor={sourceDescriptor}
        observations={[sourceObservation()]}
        disabled={false}
        complete={false}
      />,
    )
    const button = screen.getByRole('button', { name: 'Descarcă CSV' })
    expect(button).toBeDisabled()
    await userEvent.click(button)
    expect(downloadObservationsCsv).not.toHaveBeenCalled()
  })
  it('validates the descriptor before starting a download', async () => {
    render(
      <DetailExportButton
        datasetCode="TEST"
        sourceDescriptor={{}}
        observations={[sourceObservation()]}
        disabled={false}
        complete
      />,
    )
    await userEvent.click(screen.getByRole('button', { name: 'Descarcă CSV' }))
    expect(downloadObservationsCsv).not.toHaveBeenCalled()
  })
  it('exports qualified source rows without pretending their geography is exact', async () => {
    render(
      <DetailExportButton
        datasetCode="TEST"
        sourceDescriptor={sourceDescriptor}
        observations={[sourceObservation()]}
        disabled={false}
        complete
      />,
    )
    await userEvent.click(screen.getByRole('button', { name: 'Descarcă CSV' }))
    expect(downloadObservationsCsv).toHaveBeenCalledWith(
      expect.stringContaining('CONTEXTUAL'),
      expect.stringMatching(/^TEST-/),
    )
  })
})

describe('the export as a segment of the series band’s action bar', () => {
  const segment = (props: { observations: ReturnType<typeof sourceObservation>[]; disabled: boolean; complete: boolean }) =>
    render(
      <TooltipProvider delayDuration={0}>
        <DetailExportButton datasetCode="TEST" sourceDescriptor={sourceDescriptor} segmentClassName="segment" segmentLabelClassName="label" {...props} />
      </TooltipProvider>,
    )

  it.each([
    ['an incomplete selection', { observations: [sourceObservation()], disabled: false, complete: false }, 'Restrânge selecția pentru a exporta toate observațiile.'],
    ['an empty result', { observations: [], disabled: true, complete: true }, 'Nu există observații de exportat pentru această selecție.'],
  ])('stays focusable when off and says why on keyboard focus: %s', async (_name, props, reason) => {
    segment(props)
    const button = screen.getByRole('button', { name: 'Descarcă CSV' })
    expect(button).toHaveAttribute('aria-disabled', 'true')
    await userEvent.tab()
    expect(button).toHaveFocus()
    expect(await screen.findByRole('tooltip')).toHaveTextContent(reason)
    await userEvent.click(button)
    expect(downloadObservationsCsv).not.toHaveBeenCalled()
  })

  it('downloads and names the action when on', async () => {
    segment({ observations: [sourceObservation()], disabled: false, complete: true })
    const button = screen.getByRole('button', { name: 'Descarcă CSV' })
    expect(button).not.toHaveAttribute('aria-disabled')
    await userEvent.tab()
    expect(await screen.findByRole('tooltip')).toHaveTextContent('Descarcă CSV')
    await userEvent.click(button)
    expect(downloadObservationsCsv).toHaveBeenCalledTimes(1)
  })
})
