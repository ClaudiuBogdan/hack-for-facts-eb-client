// Share image for section pages, hubs and lists: the page's own title and description, and up to three of the
// section's headline counts when the page states them.
import type { ReactElement } from 'react'
import { Figures, ShareCanvas, Spacer, Text, clip, contentWidth, type Figure } from './parts'
import type { ShareTheme } from './theme'

export type SectionShareModel = {
  readonly section: string
  readonly period: string
  readonly source: string
  readonly title: string
  readonly description: string
  readonly figures: readonly Figure[]
}

export function renderSectionShare({ model, theme, logo }: { readonly model: SectionShareModel; readonly theme: ShareTheme; readonly logo: string }): ReactElement {
  const width = contentWidth()
  const size = model.title.length <= 18 ? 92 : model.title.length <= 30 ? 76 : 60
  return (
    <ShareCanvas chrome={{ theme, logo, section: model.section, period: model.period, source: model.source }}>
      <Text style={{ fontSize: size, fontFamily: theme.type.display, fontWeight: theme.type.displayWeight, lineHeight: 1.04, letterSpacing: -2, color: theme.figure, maxWidth: width, maxHeight: Math.ceil(size * 1.04 * 2) + 2, overflow: 'hidden' }}>{clip(model.title, 56)}</Text>
      <Text style={{ fontSize: 32, fontWeight: 400, lineHeight: 1.3, color: theme.soft, marginTop: 20, maxHeight: 128, overflow: 'hidden' }}>{clip(model.description, 140)}</Text>
      <Spacer />
      {model.figures.length > 0 ? <Figures theme={theme} figures={model.figures} /> : null}
    </ShareCanvas>
  )
}
