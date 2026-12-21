import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import chapters from '../article'
import { Pixel } from './picture'
import { actions } from './animation'

describe('reading illustrations', () => {
  it('pairs each numbered chapter with a distinct still and a matching thumbnail', () => {
    const pictures = new Set<string>()
    const used = new Set<string>()
    for (const [i, chapter] of chapters.slice(1, -1).entries()) {
      const root = document.createElement('div')
      root.innerHTML = renderToStaticMarkup(
        <>
          <Pixel n={i + 1} large />
          <Pixel n={i + 1} />
        </>,
      )
      const [opener, thumbnail] = Array.from(root.children)
      expect(opener?.getAttribute('aria-hidden'), chapter.id).toBe('true')
      expect(opener.innerHTML).toEqual(thumbnail.innerHTML)
      pictures.add(opener.innerHTML)
      for (const layer of opener.querySelectorAll('[data-motion]')) used.add(layer.getAttribute('data-motion')!)
    }
    expect(pictures.size).toBe(chapters.length - 2)
    expect(used).toEqual(new Set(Object.keys(actions)))
  })
})
