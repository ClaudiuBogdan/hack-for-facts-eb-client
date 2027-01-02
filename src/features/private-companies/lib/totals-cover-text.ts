import { t } from '@lingui/core/macro'

/**
 * Which companies a year's totals cover, and the statements they lack (the Ministry of Finance's IFRS file, 2012–2018). The shares
 * and amounts are the country's: beside totals of a selection they are said to be, and what the selection lacks is not known.
 */
export function totalsCoverText({ selection = false }: { readonly selection?: boolean } = {}): string {
  return selection
    ? t`Totalurile cuprind firmele din selecție cu bilanț pe acel an; cele radiate între timp intră și ele, dacă filtrele nu le exclud. Bilanțurile pe 2012–2018 depuse pe formularul IFRS nu intră în niciun total. La nivel național, ele înseamnă aproximativ 4–6% din cifra de afaceri, în funcție de an, și 3,5–7 miliarde de lei pe an din rezultatul net; într-o selecție, diferența poate fi mai mare, mai mică sau zero.`
    : t`Totalurile cuprind firmele cu bilanț pe acel an, inclusiv cele radiate între timp. Din 2012 până în 2018 lipsesc bilanțurile depuse pe formularul IFRS: aproximativ 4–6% din cifra de afaceri, în funcție de an. Din rezultatul net lipsesc 3,5–7 miliarde de lei pe an; în 2012, mai mult decât totalul afișat.`
}
