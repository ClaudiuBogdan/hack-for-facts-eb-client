import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { Alert, AlertDescription, AlertTitle } from './alert'

describe('Alert', () => {
  // A rule whose subject is any element after an `svg` sibling (`> svg ~ *`, `> svg + div`) is tried against every
  // element, <body>'s children included. Inserting at <body>'s start (Radix's focus guard) then restyles the whole
  // document. The icon's offset is keyed on the text parts' own class instead.
  it('keys the icon offset on its text parts, not on any sibling of the icon', () => {
    render(
      <Alert>
        <svg data-testid="icon" />
        <AlertTitle>Title</AlertTitle>
        <AlertDescription>Text</AlertDescription>
      </Alert>,
    )
    const alert = screen.getByRole('alert')
    expect(alert.className).not.toMatch(/svg[~+]\*|svg\+div\]/)
    expect(alert.className).toContain('[&>svg~.alert-text]:pl-7')
    expect(alert.className).toContain('[&>svg+div.alert-text]:translate-y-[-3px]')
    expect(screen.getByText('Title')).toHaveClass('alert-text')
    expect(screen.getByText('Text')).toHaveClass('alert-text')
  })

  it('keeps the classes a caller adds to the text parts', () => {
    render(
      <Alert>
        <AlertTitle className="text-lg">Title</AlertTitle>
        <AlertDescription className="space-y-2">Text</AlertDescription>
      </Alert>,
    )
    expect(screen.getByText('Title')).toHaveClass('alert-text', 'text-lg')
    expect(screen.getByText('Text')).toHaveClass('alert-text', 'space-y-2')
  })
})
