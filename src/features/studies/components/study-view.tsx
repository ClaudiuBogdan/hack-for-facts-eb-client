import { Trans } from '@lingui/react/macro'
import { notFound } from '@tanstack/react-router'
import type { StudyPageKind } from '../lib/study-head'
import { readStudyView, toStudyLocale, type StudyPageData } from '../lib/study-page-loader'
import { StudyDraftNotice } from './study-draft-notice'

export function StudyView({ data, kind, locale }: { readonly data: StudyPageData; readonly kind: StudyPageKind; readonly locale: string }) {
  const view = readStudyView(data.study.slug, kind)
  if (!view) throw notFound()
  if (!view.custom) return <view.Page data={data} readerLocale={toStudyLocale(locale)} />
  return (
    <>
      <StudyDraftNotice status={data.study.status} />
      {locale === 'en' && !data.translated && (
        <p lang="en" className="mx-auto max-w-7xl px-5 py-3 text-sm">
          <Trans>This study is available in Romanian only for now.</Trans>
        </p>
      )}
      <view.Page />
    </>
  )
}
