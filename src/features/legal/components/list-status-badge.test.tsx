import { describe, expect, it } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@/test/test-utils'
import { ListStatusBadge } from './list-status-badge'

const HELP = 'Nu avem o dovadă sigură că actul este în vigoare sau abrogat.'
const mark = () => screen.getByRole('button', { name: 'Stare necunoscută' })
/** The tooltip as the reader sees it (the primitive also keeps a copy for screen readers). */
const help = () => screen.queryByRole('tooltip')

describe('an act’s status in a list', () => {
  it('draws nothing for a status that is not loaded yet', () => {
    render(<ListStatusBadge status={null} />)
    expect(screen.queryByText('Stare necunoscută')).not.toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('says a status the server calls unknown in full, and why only when asked', () => {
    render(<ListStatusBadge status="necunoscut" />)
    expect(mark()).toHaveTextContent('Stare necunoscută')
    expect(help()).not.toBeInTheDocument()
  })

  it('says why on keyboard focus, and goes at Escape', async () => {
    render(<ListStatusBadge status="necunoscut" />)
    fireEvent.focus(mark())
    await waitFor(() => expect(help()).toHaveTextContent(HELP))
    expect(mark()).toHaveAccessibleDescription(HELP)
    fireEvent.keyDown(document, { key: 'Escape' })
    await waitFor(() => expect(help()).not.toBeInTheDocument())
  })

  it('says why on a tap', async () => {
    render(<ListStatusBadge status="necunoscut" />)
    fireEvent.pointerDown(mark(), { pointerType: 'touch' })
    fireEvent.click(mark())
    await waitFor(() => expect(help()).toHaveTextContent(HELP))
  })

  it('says why under a pointer', async () => {
    render(<ListStatusBadge status="necunoscut" />)
    fireEvent.pointerMove(mark(), { pointerType: 'mouse' })
    await waitFor(() => expect(help()).toHaveTextContent(HELP))
  })

  it('draws a known status as it is, with nothing to press', () => {
    render(<ListStatusBadge status="abrogat" />)
    expect(screen.getByText('Abrogat')).toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })
})
