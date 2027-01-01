import type { I18n } from '@lingui/core'
import { msg } from '@lingui/core/macro'

/**
 * The title and the description of `/eurostat`. Without published figures the page is the catalogue, and says so. The
 * route's head prints both; the page keeps the tab's title right in the browser, where the head comes before the read.
 */
export function eurostatHead(i18n: I18n, isCatalogueOnly: boolean) {
  const name = isCatalogueOnly ? msg`Catalogul Eurostat` : msg`România în Europa, în date Eurostat`
  const description = isCatalogueOnly
    ? msg`Caută printre seturile de date Eurostat după subiect, în română sau în engleză, ori după cod.`
    : msg`Compară România cu Uniunea Europeană sau cu un stat membru: finanțe publice, sărăcie, șomaj și PIB pe locuitor, din datele publicate de Eurostat.`
  return { title: `${i18n._(name)} — Transparenta.eu`, description: i18n._(description) }
}
