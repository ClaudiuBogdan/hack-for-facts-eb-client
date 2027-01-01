import { render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { PnrrCurrencyProvider } from '../lib/PnrrCurrencyProvider'
import type { PnrrWorkerProjectRow } from '../workers/pnrr-worker-types'
import { PnrrEmblematicProjects } from './PnrrEmblematicProjects'

const project = (title: string, componentCode: string) => ({ id: title, title, componentCode, listedFundingRon: 100, techProgress: 50, finProgress: 40 }) as PnrrWorkerProjectRow

it('dates what is paid once, above the known projects', () => {
  render(
    <PnrrCurrencyProvider currency="RON" rates={null}>
      <PnrrEmblematicProjects
        projects={[project('Creșterea conformării voluntare', 'C8'), project('Implementarea infrastructurii de cloud guvernamental', 'C7')]}
        onProjectClick={vi.fn()}
      />
    </PnrrCurrencyProvider>,
  )

  expect(screen.getAllByRole('progressbar', { name: 'Reported financial progress' })).toHaveLength(2)
  expect(screen.getAllByText('Paid: financial progress, end of October 2025')).toHaveLength(1)
})
