import { useState } from 'react'
import type { StudyLocale } from '../../../registry/study-types'
import { MetroCoverageChart, type MetroCoverageFocus } from './metro-coverage-parts'

/**
 * The interactive view of the metropolitan-coverage figure: press a part of
 * the territory in the key to read its share of each measure; press it again
 * to return to the two together. It replaces the static view in the same box
 * once the figure is near the viewport, and is the same drawing
 * (`MetroCoverageChart`): the key's entries become buttons, nothing else moves.
 */
export function MetroCoverageInteractive({ locale }: { readonly locale: StudyLocale }) {
  const [focus, setFocus] = useState<MetroCoverageFocus>(null)
  return <MetroCoverageChart locale={locale} focus={focus} onToggle={(part) => setFocus((current) => (current === part ? null : part))} />
}
