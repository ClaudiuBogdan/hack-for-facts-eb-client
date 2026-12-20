import { StudyPixelPicture } from './study-pixel-picture'
import { useStudyArticleArt } from './use-study-article'

/**
 * Whole multiples of the 32×16 grid, so every cell lands on whole pixels and
 * stays sharp: 2 pixels a cell in the contents and the reading bar, 6 at a
 * chapter's opener.
 */
const SIZE = {
  xs: 'h-8 w-16',
  lg: 'h-24 w-48',
} as const

/** A chapter's pixel drawing, or nothing when the study has none for it. */
export function StudyChapterPicture({ chapterId, size, className = '' }: { readonly chapterId: string; readonly size: keyof typeof SIZE; readonly className?: string }) {
  const rows = useStudyArticleArt().chapterPictures[chapterId]
  if (!rows) return null
  return <StudyPixelPicture rows={rows} className={`${SIZE[size]} ${className}`} />
}
