import { useMatches } from '@tanstack/react-router'

/** Root locale comes from the raw URL, before the search codec interprets JSON-like values. */
export function useLinkLanguage() {
  const english = useMatches({ select: (matches) => matches[0]?.context?.locale === 'en' })
  return english ? { lang: 'en' as const } : undefined
}

/** What a page hands a shared renderer whose links must keep its language; absent, the links stay bare. */
export type LinkLanguage = ReturnType<typeof useLinkLanguage>
