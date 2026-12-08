import { describe, expect, it, vi } from 'vitest'
import { act } from 'react'
import { hydrateRoot } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { createDefaultAnalysisReportSettings } from '@/schemas/advanced-map-analytics'
import { reportInput } from './__fixtures__/report-input'
import { MapAnalysisReport } from './map-analysis-report'

/**
 * The report in the server's HTML (Task 3 review, M-10): its sections are drawn for the default width
 * (`REPORT_DEFAULT_WIDTH`) until the browser measures it, so the server sends them, and the hydration render, drawn for
 * the same width, matches them.
 */

const SECTIONS = ['distribution', 'unusual', 'groups', 'relations']

function report() {
  return <MapAnalysisReport input={reportInput()} settings={createDefaultAnalysisReportSettings()} reader={{ seriesId: 'expenses', k: 1.5 }} onReaderChange={() => {}} onShowOnMap={() => {}} />
}

describe('MapAnalysisReport on the server', () => {
  it('sends the four sections, their charts clipped to the report until it is measured', () => {
    const html = renderToString(report())
    for (const section of SECTIONS) expect(html).toContain(`data-report-section="${section}"`)
    expect(html).toContain('overflow-x-clip')
    // The lists a chart stands for are there too: the unusual values, named.
    expect(html).toContain('Localitatea 40')
  })

  it('hydrates the server’s HTML without a mismatch, then draws for the width it measures', async () => {
    const container = document.createElement('div')
    container.innerHTML = renderToString(report())
    document.body.append(container)
    const sectionBefore = container.querySelector('[data-report-section="distribution"]')
    const onRecoverableError = vi.fn()
    let root: ReturnType<typeof hydrateRoot> | undefined
    await act(async () => {
      root = hydrateRoot(container, report(), { onRecoverableError })
    })
    expect(onRecoverableError).not.toHaveBeenCalled()
    // The server's nodes were kept, not replaced.
    expect(container.querySelector('[data-report-section="distribution"]')).toBe(sectionBefore)
    // Measured (the test environment's observer reports 1024 px): no longer clipped.
    expect(container.innerHTML).not.toContain('overflow-x-clip')
    await act(async () => root?.unmount())
    container.remove()
  })
})
