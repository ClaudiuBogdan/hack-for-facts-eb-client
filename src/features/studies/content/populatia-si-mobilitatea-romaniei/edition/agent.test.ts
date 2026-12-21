import { describe, expect, it } from 'vitest'
import { STUDY } from '..'
import { renderStudyMarkdown } from './agent'

describe('web study for automated readers', () => {
  it.each(['article', 'methodology', 'demography'] as const)('shares verified %s passages, disclosure and citations', kind => {
    const text = renderStudyMarkdown(kind, 'https://transparenta.eu')
    expect(text).toContain(STUDY.title.ro)
    expect(text).toContain('inteligență artificială')
    expect(text).toContain('](https://transparenta.eu/studii/' + STUDY.slug)
    expect(text).toContain('> [')
    expect(text).not.toMatch(/<Claim |<Explore |<Comparison |<References |\]\(\?v=|romania-dincolo-de-granitele-administrative-2026.pdf/)
    if (kind === 'article') {
      expect(text).toContain('3.181')
      for (const chapter of STUDY.chapters) expect(text).toContain('#' + encodeURIComponent(chapter.anchor) + ')')
    }
  })
})
