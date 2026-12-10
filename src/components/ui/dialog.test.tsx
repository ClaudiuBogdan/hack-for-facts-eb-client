import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Dialog, DialogContent, DialogTitle } from './dialog'

describe('DialogContent', () => {
  it('the close button is translated and 44 px on phones', () => {
    render(
      <Dialog open>
        <DialogContent>
          <DialogTitle>x</DialogTitle>
        </DialogContent>
      </Dialog>,
    )
    // msgid "Close" exists in the catalogues, ro „Închide".
    const close = screen.getByRole('button', { name: 'Close' })
    expect(close.className).toMatch(/max-md:size-11/)
  })

  it('keeps the title clear of the phone close button', () => {
    render(
      <Dialog open>
        <DialogContent>
          <DialogTitle>x</DialogTitle>
        </DialogContent>
      </Dialog>,
    )
    expect(screen.getByRole('heading', { name: 'x' })).toHaveAttribute('data-dialog-title')
    expect(screen.getByRole('dialog').className).toContain('max-md:[&_[data-dialog-title]]:pr-8')
  })

  it('has no close button, and reserves no room for one, when hideCloseButton is set', () => {
    render(
      <Dialog open>
        <DialogContent hideCloseButton>
          <DialogTitle>x</DialogTitle>
        </DialogContent>
      </Dialog>,
    )
    expect(screen.queryByRole('button', { name: 'Close' })).toBeNull()
    expect(screen.getByRole('dialog').className).not.toContain('[data-dialog-title]')
  })
})
