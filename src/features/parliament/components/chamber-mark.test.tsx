import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { ChamberMark } from './chamber-mark'

describe('ChamberMark', () => {
  it.each([
    ['camera', 'Camera Deputaților', 'rounded-[2px]'],
    ['senat', 'Senat', 'rounded-full'],
    ['comun', 'Camerele reunite', 'border-2'],
  ] as const)('marks %s with its own shape and its name', (chamber, name, shape) => {
    const { container } = render(<ChamberMark chamber={chamber} />)
    expect(screen.getByText(name)).toBeInTheDocument()
    expect(container.querySelector('[aria-hidden="true"]')).toHaveClass(shape)
  })

  it('never colours a chamber green or red: the voting colours are for how a vote went', () => {
    for (const chamber of ['camera', 'senat', 'comun'] as const) {
      const { container, unmount } = render(<ChamberMark chamber={chamber} />)
      expect(container.innerHTML).not.toMatch(/parliament-(commons|senate)|green|red|emerald|rose/u)
      unmount()
    }
  })

  it('keeps the name for screen readers when the column already names the chamber', () => {
    render(<ChamberMark chamber="senat" hideName />)
    expect(screen.getByText('Senat')).toHaveClass('sr-only')
  })
})
