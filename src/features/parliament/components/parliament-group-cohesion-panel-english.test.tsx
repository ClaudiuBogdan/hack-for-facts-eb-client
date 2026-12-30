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

describe('ParliamentGroupCohesionPanel in English', () => {
  it('shows how the votes split and says nothing about unity', () => {
    const row: ParliamentGroupCohesion = { groupName: 'PSD', forPct: 60.5, againstPct: 39.5, cohesionIndex: 0.9, voteCount: 296 }
    const { container } = render(
      <ParliamentGroupCohesionPanel groupName="PSD" chamber="camera" row={row} rows={[row]} window={{ from: '2026-01-28', to: '2026-07-28' }} isLoading={false} isError={false} />,
    )
    expect(screen.getByText('60.5%')).toBeInTheDocument()
    expect(container).not.toHaveTextContent(/cohesion|united|divided|ranked|0\.90/i)
    expect(container.textContent).not.toMatch(romanianGuard(['grup', 'grupului', 'locul', 'unit', 'divizat']))
  })
})
