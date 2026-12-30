/** The group's vote panel read in English, through the English catalogue itself (`englishLingui`). */
import { render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import type { ParliamentGroupCohesion } from '@/schemas/parliament'
import { romanianGuard } from '../test-utils/english-lingui'

const lingui = await vi.hoisted(async () => {
  const { englishLingui } = await import('../test-utils/english-lingui')
  return englishLingui({ own: /^#: src\/features\/parliament\/(components\/parliament-group-cohesion-panel|lib\/(group-theme|vote-position-labels))/m })
})

vi.mock('@lingui/core/macro', () => ({ t: lingui.t, msg: lingui.t, defineMessage: <T,>(value: T) => value, plural: lingui.plural }))
vi.mock('../hooks/use-parliament-locale', () => ({ useParliamentLocale: () => 'en' }))
vi.mock('@tanstack/react-router', () => ({ Link: ({ children }: { readonly children?: ReactNode }) => <a href="/">{children}</a> }))

import { ParliamentGroupCohesionPanel } from './parliament-group-cohesion-panel'

function readPanel(cohesionIndex: number) {
  const row: ParliamentGroupCohesion = { groupName: 'PSD', forPct: 60, againstPct: 40, cohesionIndex, voteCount: 296 }
  render(<ParliamentGroupCohesionPanel groupName="PSD" chamber="camera" row={row} rows={[row]} window={{ from: '2026-01-28', to: '2026-07-28' }} isLoading={false} isError={false} />)
  expect(document.body.textContent).not.toMatch(romanianGuard(['grup', 'grupului', 'locul', 'unit', 'divizat']))
  return screen
}

describe('ParliamentGroupCohesionPanel in English', () => {
  it('puts no word on a low index and explains it without the claim about 1.00', () => {
    const page = readPanel(0.46)
    expect(page.getByText('0.46')).toBeInTheDocument()
    expect(page.getByText('The cohesion index measures how often the group’s members voted the same way.')).toBeInTheDocument()
    expect(document.body).not.toHaveTextContent(/divided|united|1\.00 means|as one/i)
  })

  it('keeps the word on a high index', () => {
    expect(readPanel(0.9).getByText('Very united')).toBeInTheDocument()
  })
})
