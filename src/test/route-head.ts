/** The links of an indexed page: its own address in the page's language, and the page in both. */
export function indexedLinks(address: string, locale: 'ro' | 'en' = 'ro') {
  const english = `${address}${address.includes('?') ? '&' : '?'}lang=en`
  return [
    { rel: 'canonical', href: locale === 'en' ? english : address },
    { rel: 'alternate', hrefLang: 'ro', href: address },
    { rel: 'alternate', hrefLang: 'en', href: english },
    { rel: 'alternate', hrefLang: 'x-default', href: address },
  ]
}
