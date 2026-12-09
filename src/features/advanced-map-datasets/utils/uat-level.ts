import { t } from '@lingui/core/macro'

function fold(text: string): string {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()
}

/**
 * A UAT's kind in the reader's words, from the directory's `natLevName` („Oras”, „Municipiu resedinta de judet”, …).
 * Null for a commune: most UATs are communes, so the kind is said only when it is something else (R13-M4). A kind the
 * directory adds later shows as the directory writes it.
 */
export function uatLevelLabel(levelName: string | null | undefined): string | null {
  const level = fold(levelName ?? '')
  if (level === '' || level === 'comuna') return null
  if (level === 'oras') return t`Town`
  if (level.startsWith('municipiu resedinta')) return t`County seat`
  if (level.startsWith('municipiu')) return t`Municipality`
  if (level.startsWith('secto')) return t`Sector`
  return levelName?.trim() ?? null
}
