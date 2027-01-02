import type { I18n } from '@lingui/core'
import { msg } from '@lingui/core/macro'

/** The title and the description of `/eurostat`, the same with published figures or with the catalogue alone. */
export function eurostatHead(i18n: I18n) {
  return {
    title: `${i18n._(msg`Date Eurostat despre România și Europa`)} — Transparenta.eu`,
    description: i18n._(
      msg`Caută seturi de date Eurostat după subiect, în română sau în engleză, ori după cod, și deschide-le pe Transparenta.eu.`
    ),
  }
}
