import { describe, expect, it } from 'vitest'
import { flattenMarkdownLine } from './map-viewer-markdown-line'

describe('flattenMarkdownLine', () => {
  it('makes a heading, a paragraph with a link and emphasis, and a list one plain line', () => {
    const markdown = '## Cum se citește\n\nCuloarea vine din [totalul zonei](https://example.com/z) și **populația** ei.\n\n- primul punct\n- al _doilea_ punct'
    expect(flattenMarkdownLine(markdown)).toEqual({
      text: 'Cum se citește · Culoarea vine din totalul zonei și populația ei. · primul punct · al doilea punct',
      parts: 4,
    })
  })

  it('joins a paragraph’s wrapped lines with a space, and counts it as one part', () => {
    expect(flattenMarkdownLine('Harta arată\ncheltuielile primăriilor.')).toEqual({ text: 'Harta arată cheltuielile primăriilor.', parts: 1 })
  })

  it('keeps an image’s alt text only, drops code marks, raw HTML and rules, and leaves snake_case alone', () => {
    const markdown = 'Vezi ![harta veche](https://example.com/h.png) și `cod_siruta` <b>aici</b>.\n\n---\n\n> Citat'
    expect(flattenMarkdownLine(markdown)).toEqual({ text: 'Vezi harta veche și cod_siruta aici. · Citat', parts: 2 })
  })

  it('is empty for an empty description', () => {
    expect(flattenMarkdownLine('  \n ')).toEqual({ text: '', parts: 0 })
  })
})
