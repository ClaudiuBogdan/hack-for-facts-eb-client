import { createLazyFileRoute } from '@tanstack/react-router'
import { getUserLocale } from '@/lib/utils'
import { TermsContentEn } from '@/components/legal/TermsContentEn'
import { TermsContentRo } from '@/components/legal/TermsContentRo'

export const Route = createLazyFileRoute('/terms')({
  component: TermsPage,
})

function TermsPage() {
  const locale = getUserLocale()
  return locale === 'en' ? <TermsContentEn /> : <TermsContentRo />
}
