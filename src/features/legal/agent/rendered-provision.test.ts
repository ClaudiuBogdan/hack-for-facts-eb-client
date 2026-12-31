import { afterEach, describe, expect, it } from 'vitest'
import { readRenderedProvision } from './rendered-provision'

/** A provision's words read from the act's text on screen: the reader's own block ids, the Portal's notes left out. */

afterEach(() => {
  document.body.innerHTML = ''
})

describe('readRenderedProvision', () => {
  it('reads a block of the text on screen with its children, whitespace folded, notes left out and counted', () => {
    document.body.innerHTML = `
      <article id="reader-content">
        <div id="tldf-1.2" data-kind="articol">Articolul 8^1
          <div id="tldf-1.2.1" data-kind="alineat">(1) Autoritatea contractantă publică anunțul.</div>
          <div data-kind="nota">Notă: modificat prin OUG nr. 1/2020. <div data-kind="nota">Notă în notă.</div></div>
          <div data-annotation="amendment_note">(la 01-01-2024 modificat)</div>
        </div>
      </article>`
    expect(readRenderedProvision('1.2')).toEqual({ text: 'Articolul 8^1 (1) Autoritatea contractantă publică anunțul.', notesOmitted: 2, repealMark: 'no-mark', isNote: false })
    expect(readRenderedProvision('1.2.1')).toEqual({ text: '(1) Autoritatea contractantă publică anunțul.', notesOmitted: 0, repealMark: 'no-mark', isNote: false })
  })

  it('knows a path that is a Portal note, or a line of one', () => {
    document.body.innerHTML = '<article id="reader-content"><div id="tldf-2" data-kind="nota">Notă <p id="tldf-2.1">Text de notă.</p></div></article>'
    expect(readRenderedProvision('2')?.isNote).toBe(true)
    expect(readRenderedProvision('2.1')?.isNote).toBe(true)
  })

  it('reads nothing outside the act’s text, nor a block not rendered', () => {
    document.body.innerHTML = '<nav><a id="tldf-1.3">Articolul 9</a></nav><article id="reader-content"></article>'
    expect(readRenderedProvision('1.3')).toBeNull()
    expect(readRenderedProvision('1.4')).toBeNull()
  })
})
