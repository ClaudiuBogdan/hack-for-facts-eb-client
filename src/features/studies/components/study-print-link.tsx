import { ArrowUpRight, FileText } from 'lucide-react'
import { localized, type StudyLocale, type StudyMeta } from '../registry/study-types'
import { STUDY_LINK } from './study-theme'

export function StudyPrintLink({ study, locale }: { readonly study: StudyMeta; readonly locale: StudyLocale }) {
  const edition = study.printEdition
  if (!edition) return null
  return (
    <a
      href={edition.url}
      type="application/pdf"
      hrefLang="ro"
      target="_blank"
      rel="noopener noreferrer"
      className={`${STUDY_LINK.action} ${STUDY_LINK.focus} mt-1 print:hidden`}
    >
      <FileText size={16} aria-hidden="true" />
      {localized(edition.label, locale)}
      <ArrowUpRight size={14} aria-hidden="true" />
    </a>
  )
}
