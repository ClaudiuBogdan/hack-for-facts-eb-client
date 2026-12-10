import { t } from '@lingui/core/macro'
import { HubInfoNote } from '@/features/statistics/components/hub/hub-info-note'
import { useParliamentFreshness } from '../hooks/use-parliament-data'
import { useParliamentLocale } from '../hooks/use-parliament-locale'
import { formatSyncDate } from '../lib/formatting'
import { ParliamentListSourceLine } from './parliament-list-frame'

/**
 * The votes list's source, said once (the frame's slot: beside the title from `lg`, at the foot on a phone), with
 * what „Despre aceste date" held behind one info button: what a row is, what the thumbs say and do not say, and the
 * known gaps of the newest data. The load date is the API's, never the request's.
 */
export function VotesRegisterSource() {
  const freshness = useParliamentFreshness()
  const locale = useParliamentLocale()
  const loaded = freshness.data?.lastLoadedAt
  const loadedText = loaded && !Number.isNaN(new Date(loaded).getTime()) ? formatSyncDate(loaded, locale) : null
  return (
    <div className="flex items-start gap-1.5 lg:justify-end" data-votes-source>
      <ParliamentListSourceLine>
        {t`Surse:`} <span className="font-medium text-foreground">cdep.ro</span>, <span className="font-medium text-foreground">senat.ro</span>
        {loadedText ? t`, date încărcate la ${loadedText}` : null}
      </ParliamentListSourceLine>
      <HubInfoNote label={t`Despre aceste date`}>
        <p>{t`Un rând este o divizare: o singură chemare la vot din plen. Ședințele comune ale celor două Camere apar sub numele „Camerele reunite".`}</p>
        <p>{t`Degetul în sus numără voturile „pentru", cel în jos voturile „împotrivă"; partea mai mare este scrisă îngroșat. Asta nu spune ce s-a hotărât despre un proiect: votul poate fi pe un raport de respingere sau pe un amendament.`}</p>
        <p>{t`Ora este cea tipărită de Camera Deputaților pentru voturile ei și pentru ședințele comune; Senatul nu publică ora votului.`}</p>
        <p>{t`Titlurile sunt cele publicate de fiecare Cameră. Voturile noi ale Senatului ajung deocamdată fără tip și fără legătura către proiect: le arătăm cum au fost publicate, fără să ghicim proiectul.`}</p>
        <p>{t`Un total de peste 10.000 este o estimare.`}</p>
      </HubInfoNote>
    </div>
  )
}
