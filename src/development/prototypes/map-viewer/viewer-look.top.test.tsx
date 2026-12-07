import { describe, expect, it, vi } from 'vitest'
import { useRef } from 'react'
import { act, render } from '@testing-library/react'
import { useViewerTop } from './viewer-look.top'

function Probe({ onStyle }: Readonly<{ onStyle: (style: unknown) => void }>) {
  const ref = useRef<HTMLDivElement>(null)
  const style = useViewerTop(ref)
  onStyle(style)
  return <div ref={ref} data-testid="top" style={style} />
}

describe('useViewerTop', () => {
  it('sets --viewer-top to the element’s distance from the document’s top, and again on a resize', () => {
    let top = 212
    const rect = vi
      .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
      .mockImplementation(() => ({ top, left: 0, right: 0, bottom: 0, width: 0, height: 0, x: 0, y: 0, toJSON: () => ({}) }))
    const styles: unknown[] = []
    const { getByTestId } = render(<Probe onStyle={(style) => styles.push(style)} />)
    // Unset on the first render (the server's and the hydration's): the frame then takes the window's height.
    expect(styles[0]).toBeUndefined()
    expect(getByTestId('top').style.getPropertyValue('--viewer-top')).toBe('212px')
    // The data notice dismissed: the frame moves up.
    top = 0
    act(() => void window.dispatchEvent(new Event('resize')))
    expect(getByTestId('top').style.getPropertyValue('--viewer-top')).toBe('0px')
    rect.mockRestore()
  })
})
