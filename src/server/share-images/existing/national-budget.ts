import { createElement } from 'react'
import type { NationalBudgetShareImageViewModel } from './national-budget-data'

const IMAGE_WIDTH = 1200
const IMAGE_HEIGHT = 630
const UNAVAILABLE = '—'

const NAVY = '#1b4298'
const SOFT = 'rgba(255, 255, 255, 0.85)'
const QUIET = 'rgba(255, 255, 255, 0.8)'

/**
 * The text with a zero-width space between its letters. Satori measures a
 * word letter by letter but draws it kerned, so a kerned pair („7." in
 * „7.669") leaves a gap after its word; drawn letter by letter too, the
 * spacing is the measured one. The lines never wrap, so the breaks it adds
 * are never taken.
 */
function unkerned(text: string): string {
  // By code point; a combining mark stays with its letter.
  return Array.from(text).reduce((out, char) => (out === '' || /\p{M}/u.test(char) ? out + char : `${out}\u200b${char}`), '')
}

/** One line of text, cut with an ellipsis rather than wrapped or spilled. */
function textLine(text: string, style: Record<string, string | number>) {
  return createElement('div', { style: { display: 'flex', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', ...style } }, unkerned(text))
}

export function renderNationalBudgetCard({ data: viewModel }: { readonly data: NationalBudgetShareImageViewModel }) {
  return createElement(
    'div',
    {
      style: {
        width: `${IMAGE_WIDTH}px`,
        height: `${IMAGE_HEIGHT}px`,
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        fontFamily: 'Inter',
        backgroundColor: NAVY,
        color: '#ffffff',
        padding: '60px',
      },
    },
    createElement(
      'div',
      { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 30, fontWeight: 500, color: SOFT } },
      textLine(viewModel.brand, { flexShrink: 1, minWidth: 0 }),
      textLine(viewModel.period, { flexShrink: 0, marginLeft: 24 }),
    ),
    createElement(
      'div',
      { style: { display: 'flex', flexDirection: 'column' } },
      textLine(viewModel.headline, { fontSize: 42, fontWeight: 500, color: 'rgba(255, 255, 255, 0.9)' }),
      // The prototype's −0.04em, halved: the zero-width spaces between the letters take it too. No figure, no line:
      // a dash this size reads as a bar.
      viewModel.figure === UNAVAILABLE ? null : textLine(viewModel.figure, { fontSize: 156, fontWeight: 800, lineHeight: 0.95, letterSpacing: -3, marginTop: 8 }),
      textLine(viewModel.note, { fontSize: 36, fontWeight: 400, color: SOFT, marginTop: 16 }),
    ),
    createElement(
      'div',
      {
        style: {
          display: 'flex',
          borderTop: '1px solid rgba(255, 255, 255, 0.3)',
          paddingTop: 26,
          minHeight: 110,
        },
      },
      ...viewModel.lines.map((line, index) =>
        createElement(
          'div',
          {
            key: line.label,
            style: { display: 'flex', flexDirection: 'column', flex: 1, minWidth: 0, marginLeft: index === 0 ? 0 : 30 },
          },
          textLine(line.label, { fontSize: 27, fontWeight: 400, color: QUIET }),
          textLine(line.value, { fontSize: 43, fontWeight: 600, marginTop: 4 }),
        ),
      ),
    ),
  )
}
