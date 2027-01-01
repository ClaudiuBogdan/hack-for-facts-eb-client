import { describe, expect, it } from 'vitest'
import { render } from '@/test/test-utils'
import { TldfBlocksView } from '../components/reader/tldf-blocks'
import type { TldfBlock } from '../lib/tldf/types'
import { readRenderedProvision } from './rendered-provision'

/** The quote read from what the reader itself draws, not from marks a test writes. */

const REPEALED = { struck: 'full', struck_repealed: true } as const
const words = (id: string, kind: string, text: string, more: Partial<TldfBlock> = {}): TldfBlock => ({ id, kind, type: 'X', span: [0, text.length], content: [{ sep: '\n', text, span: [0, text.length] }], ...more })
const holding = (id: string, kind: string, children: readonly TldfBlock[], more: Partial<TldfBlock> = {}): TldfBlock => ({ id, kind, type: 'X', span: [0, 100], content: [], children: [...children], ...more })

const draw = (...blocks: readonly TldfBlock[]) =>
  render(
    <article id="reader-content">
      <TldfBlocksView blocks={blocks} marks={[]} containsNonBmp={false} />
    </article>,
  )

describe('a quote of what the reader draws', () => {
  it('marks the repealed paragraph of an article where it stands, and no other', () => {
    draw(holding('9', 'articol', [words('9.1', 'alineat', '(1) Termenul este de 30 de zile.', REPEALED), words('9.2', 'alineat', '(2) Cererea se depune în scris.')]))
    expect(readRenderedProvision('9')).toMatchObject({ text: '[repealed] (1) Termenul este de 30 de zile. [/repealed] (2) Cererea se depune în scris.', repealMark: 'in-part' })
    expect(readRenderedProvision('9.1')).toMatchObject({ text: '(1) Termenul este de 30 de zile.', repealMark: 'whole' })
    expect(readRenderedProvision('9.2')).toMatchObject({ text: '(2) Cererea se depune în scris.', repealMark: 'no-mark' })
  })

  it('says of a paragraph or a list item that what holds it is repealed', () => {
    draw(
      holding('10', 'articol', [words('10.1', 'alineat', '(1) Text.'), words('10.2', 'alineat', '(2) Alt text.', REPEALED)], REPEALED),
      holding('11', 'lista', [words('11.1', 'element_lista', 'a) un punct;')], REPEALED),
    )
    expect(readRenderedProvision('10')).toMatchObject({ text: '(1) Text. (2) Alt text.', repealMark: 'whole' })
    expect(readRenderedProvision('10.1')).toMatchObject({ text: '(1) Text.', repealMark: 'whole' })
    expect(readRenderedProvision('11.1')?.repealMark).toBe('whole')
  })

  it('says it of a table, of each cell of a repealed row, and of a cell of its own', () => {
    draw(
      holding('12', 'tabel', [holding('12.1', 'rand', [words('12.1.1', 'celula', 'A')])], REPEALED),
      holding('13', 'tabel', [
        holding('13.1', 'rand', [words('13.1.1', 'celula', 'B'), words('13.1.2', 'celula', 'C')], REPEALED),
        holding('13.2', 'rand', [words('13.2.1', 'celula', 'D', REPEALED), words('13.2.2', 'celula', 'E')]),
      ]),
    )
    const mark = (path: string) => readRenderedProvision(path)?.repealMark
    expect([mark('12'), mark('12.1.1')]).toEqual(['whole', 'whole'])
    expect([mark('13'), mark('13.1'), mark('13.1.1'), mark('13.1.2')]).toEqual(['in-part', 'whole', 'whole', 'whole'])
    expect([mark('13.2'), mark('13.2.1'), mark('13.2.2')]).toEqual(['in-part', 'whole', 'no-mark'])
  })
})
