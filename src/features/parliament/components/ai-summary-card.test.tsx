import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { AiSummaryCard } from './ai-summary-card'

// The suite's `useLingui` reports `en`; these assertions read the Romanian page, dates included.
vi.mock('../hooks/use-parliament-locale', () => ({ useParliamentLocale: () => 'ro' }))

const WARNING = 'Rezumat generat automat de un model AI. Nu este un document oficial și poate conține erori — verificați sursa oficială.'

describe('AiSummaryCard', () => {
  it('renders the warning, the summary, its chips, and the model with the day it wrote the summary', () => {
    render(
      <AiSummaryCard
        model="glm-5.2"
        summary="Proiectul aprobă bugetul de stat pe 2026."
        // 22:53 in UTC is already the 21st in Romania.
        generatedAt="2026-06-20T22:53:03Z"
        topic="Buget"
        domains={['Finanțe publice']}
        keywords={['buget']}
      />,
    )
    expect(screen.getByText(WARNING)).toBeInTheDocument()
    expect(screen.getByText('Rezumat generat de AI')).toBeInTheDocument()
    expect(screen.getByText('Proiectul aprobă bugetul de stat pe 2026.')).toBeInTheDocument()
    expect(screen.getByText(/^model glm-5\.2/).textContent).toBe('model glm-5.2 · rezumat generat la 21 iunie 2026')
    expect(screen.getByText('Finanțe publice')).toBeInTheDocument()
    expect(screen.getByText('buget')).toBeInTheDocument()
  })

  it('names no day when the summary has none, and still warns', () => {
    render(<AiSummaryCard model="glm-5.2" />)
    expect(screen.getByText(/^model glm-5\.2/).textContent).toBe('model glm-5.2')
    expect(screen.getByText(WARNING)).toBeInTheDocument()
  })
})
