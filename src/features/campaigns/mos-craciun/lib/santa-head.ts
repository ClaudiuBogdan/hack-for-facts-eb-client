import { msg } from '@lingui/core/macro'
import { getSiteUrl } from '@/config/env'
import { translatorFor } from '@/lib/i18n'
import { buildRouteHead, type SeoLocale } from '@/lib/page-head'

export const SANTA_PATH = '/mos-craciun'

/**
 * The page is for sharing, not for searching: an invented company must not
 * stand among real ones in a search engine, so it stays out of the index, and
 * its title and picture say what it is wherever its link goes.
 */
export function buildSantaHead(locale: SeoLocale) {
  const translator = translatorFor(locale, SANTA_PATH)
  const siteUrl = getSiteUrl()
  return buildRouteHead({
    siteUrl,
    path: SANTA_PATH,
    locale,
    title: translator._(msg`Moș Crăciun Laponia, o firmă inventată de Crăciun`),
    description: translator._(msg`2.400 de spiriduși angajați, 25 de milioane de lei profit și trei procese pentru jucării. Firma e inventată. Restul datelor de pe Transparenta.eu sunt reale.`),
    indexable: false,
    image: {
      url: `${siteUrl.replace(/\/+$/u, '')}/assets/images/campaigns/mos-craciun.jpg`,
      alt: translator._(msg`Moș Crăciun Laponia: Moșul cu un ren, un contabil și doi spiriduși. Pagină inventată, de Crăciun.`),
      width: 1200,
      height: 630,
    },
  })
}
