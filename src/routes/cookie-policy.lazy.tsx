import { createLazyFileRoute } from '@tanstack/react-router'
import { getUserLocale } from '@/lib/utils'
import { CookiePolicyContentEn } from '@/components/legal/CookiePolicyContentEn'
import { CookiePolicyContentRo } from '@/components/legal/CookiePolicyContentRo'

export const Route = createLazyFileRoute('/cookie-policy')({
  component: CookiePolicyPage,
})

function CookiePolicyPage() {
  const locale = getUserLocale()
  return locale === 'en' ? <CookiePolicyContentEn /> : <CookiePolicyContentRo />
}
