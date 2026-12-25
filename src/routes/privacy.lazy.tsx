import { createLazyFileRoute } from '@tanstack/react-router'
import { getUserLocale } from '@/lib/utils'
import { PrivacyContentEn } from '@/components/legal/PrivacyContentEn'
import { PrivacyContentRo } from '@/components/legal/PrivacyContentRo'

export const Route = createLazyFileRoute('/privacy')({
  component: PrivacyPage,
})

function PrivacyPage() {
  const locale = getUserLocale()
  return locale === 'en' ? <PrivacyContentEn /> : <PrivacyContentRo />
}
