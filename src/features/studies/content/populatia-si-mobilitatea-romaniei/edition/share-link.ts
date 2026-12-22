import { approvedChapters } from './structure'
import { findingsOf, themes } from './themes'

// A hash scrolls readers to the exact passage. Only the query is visible to preview crawlers.
export function studyShareLink(link: URL) {
  let anchor: string
  try {
    anchor = decodeURIComponent(link.hash.slice(1))
  } catch {
    return link.href
  }
  if (!anchor) return link.href
  if (link.pathname.endsWith('/sinteza')) {
    const theme = themes.find(t => t.id === anchor || findingsOf(t).some(f => f.key === anchor))
    if (theme) link.searchParams.set('tema', theme.id)
  } else {
    const chapter = approvedChapters.find(c => c.anchor === anchor)
    if (chapter) link.searchParams.set('capitol', String(chapter.number))
  }
  return link.href
}
