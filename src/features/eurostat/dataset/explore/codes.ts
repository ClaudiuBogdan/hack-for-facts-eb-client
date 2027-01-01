import { countryName } from '@/features/eurostat/explorer/labels'

/**
 * Names for the dimensions and codes that mean the same in every Eurostat dataset. The API serves codes only, so this
 * is a reading aid: the code is always printed beside the name, and a code that is not here is printed alone. Never
 * add one whose meaning depends on the dataset.
 */
type Name = readonly [ro: string, en: string]

const pick = (name: Name | undefined, locale: string): string | null =>
  name === undefined ? null : name[locale === 'ro' ? 0 : 1]

const AXES = new Map<string, Name>([
  ['geo', ['Zonă geografică', 'Geographic area']],
  ['freq', ['Frecvență', 'Frequency']],
  ['unit', ['Unitate de măsură', 'Unit of measure']],
  ['sex', ['Sex', 'Sex']],
  ['age', ['Vârstă', 'Age']],
  ['partner', ['Partener', 'Partner']],
  ['citizen', ['Cetățenie', 'Citizenship']],
  ['c_birth', ['Țara nașterii', 'Country of birth']],
  ['currency', ['Monedă', 'Currency']],
  ['sector', ['Sector instituțional', 'Institutional sector']],
  ['na_item', ['Indicator din conturile naționale', 'National accounts indicator']],
  ['nace_r2', ['Activitate economică (NACE Rev. 2)', 'Economic activity (NACE Rev. 2)']],
  ['nace_r1', ['Activitate economică (NACE Rev. 1.1)', 'Economic activity (NACE Rev. 1.1)']],
  ['cofog99', ['Funcție publică (COFOG)', 'Function of government (COFOG)']],
  ['coicop', ['Scopul consumului (COICOP)', 'Consumption purpose (COICOP)']],
  ['isced11', ['Nivel de educație (ISCED 2011)', 'Education level (ISCED 2011)']],
  ['isced97', ['Nivel de educație (ISCED 1997)', 'Education level (ISCED 1997)']],
  ['isco08', ['Ocupație (ISCO-08)', 'Occupation (ISCO-08)']],
  ['icd10', ['Cauză medicală (ICD-10)', 'Medical cause (ICD-10)']],
  ['siec', ['Produs energetic (SIEC)', 'Energy product (SIEC)']],
  ['nrg_bal', ['Bilanț energetic', 'Energy balance']],
  ['wstatus', ['Statut ocupațional', 'Activity and employment status']],
  ['worktime', ['Program de lucru', 'Working time']],
  ['duration', ['Durată', 'Duration']],
  ['deg_urb', ['Grad de urbanizare', 'Degree of urbanisation']],
  ['hhtyp', ['Tipul gospodăriei', 'Type of household']],
  ['size_emp', ['Mărime după numărul de angajați', 'Size by number of employees']],
  ['s_adj', ['Ajustare sezonieră', 'Seasonal adjustment']],
  ['stk_flow', ['Stoc sau flux', 'Stock or flow']],
  ['airpol', ['Poluant atmosferic', 'Air pollutant']],
])

const CODES: Readonly<Record<string, ReadonlyMap<string, Name>>> = {
  freq: new Map<string, Name>([
    ['A', ['Anual', 'Annual']],
    ['S', ['Semestrial', 'Half-yearly']],
    ['Q', ['Trimestrial', 'Quarterly']],
    ['M', ['Lunar', 'Monthly']],
    ['W', ['Săptămânal', 'Weekly']],
    ['D', ['Zilnic', 'Daily']],
  ]),
  sex: new Map<string, Name>([
    ['T', ['Total', 'Total']],
    ['F', ['Femei', 'Females']],
    ['M', ['Bărbați', 'Males']],
  ]),
  s_adj: new Map<string, Name>([
    ['NSA', ['Date neajustate', 'Unadjusted data']],
    ['SA', ['Ajustate sezonier', 'Seasonally adjusted']],
    ['CA', ['Ajustate după calendar', 'Calendar adjusted']],
    ['SCA', ['Ajustate sezonier și după calendar', 'Seasonally and calendar adjusted']],
  ]),
  unit: new Map<string, Name>([
    ['NR', ['Număr', 'Number']],
    ['PC', ['Procente', 'Percentage']],
    ['PC_GDP', ['% din PIB', '% of GDP']],
    ['PC_POP', ['% din populația totală', '% of total population']],
    ['PC_ACT', ['% din populația activă', '% of the labour force']],
    ['PER', ['Persoane', 'Persons']],
    ['THS_PER', ['Mii de persoane', 'Thousand persons']],
    ['P_HTHAB', ['La 100.000 de locuitori', 'Per hundred thousand inhabitants']],
    ['EUR', ['Euro', 'Euro']],
    ['EUR_HAB', ['Euro pe locuitor', 'Euro per inhabitant']],
    ['THS_EUR', ['Mii de euro', 'Thousand euro']],
    ['MIO_EUR', ['Milioane de euro', 'Million euro']],
    ['NAC', ['Monedă națională', 'National currency']],
    ['MIO_NAC', ['Milioane de unități de monedă națională', 'Million units of national currency']],
    ['THS_T', ['Mii de tone', 'Thousand tonnes']],
    ['GWH', ['Gigawați-oră', 'Gigawatt-hour']],
    ['HA', ['Hectare', 'Hectare']],
  ]),
}

/** Countries outside the Union and the current aggregates; `countryName` has the member states and EU-27. */
const PLACES = new Map<string, Name>([
  ['EA20', ['Zona euro, 20 de țări', 'Euro area, 20 countries']],
  ['EA19', ['Zona euro, 19 țări', 'Euro area, 19 countries']],
  ['EU28', ['UE-28', 'EU-28']],
  ['AL', ['Albania', 'Albania']],
  ['BA', ['Bosnia și Herțegovina', 'Bosnia and Herzegovina']],
  ['CH', ['Elveția', 'Switzerland']],
  ['GE', ['Georgia', 'Georgia']],
  ['IS', ['Islanda', 'Iceland']],
  ['LI', ['Liechtenstein', 'Liechtenstein']],
  ['MD', ['Republica Moldova', 'Moldova']],
  ['ME', ['Muntenegru', 'Montenegro']],
  ['MK', ['Macedonia de Nord', 'North Macedonia']],
  ['NO', ['Norvegia', 'Norway']],
  ['RS', ['Serbia', 'Serbia']],
  ['TR', ['Turcia', 'Türkiye']],
  ['UA', ['Ucraina', 'Ukraine']],
  ['UK', ['Regatul Unit', 'United Kingdom']],
  ['US', ['Statele Unite', 'United States']],
  ['XK', ['Kosovo', 'Kosovo']],
])

const PLACE_AXES = new Set(['geo', 'partner', 'citizen', 'c_birth'])

/** „19 ani", „20 de ani". */
const years = (count: number): string => {
  const rest = count % 100
  return count === 1 ? '1 an' : rest > 0 && rest < 20 ? `${count} ani` : `${count} de ani`
}

/** Ages are spelled by rule: `Y15-24`, `Y_LT15`, `Y_GE65`, `Y5`. */
function ageName(code: string): Name | undefined {
  const range = /^Y(\d{1,3})-(\d{1,3})$/u.exec(code)
  if (range) {
    const [, first, last] = range
    return [`${first}–${years(Number(last))}`, `${first}–${last} years`]
  }
  const open = /^Y_(LT|GE)(\d{1,3})$/u.exec(code)
  if (open) {
    const [, side, limit] = open
    return side === 'LT'
      ? [`Sub ${years(Number(limit))}`, `Under ${limit} years`]
      : [`${years(Number(limit))} și peste`, `${limit} years and over`]
  }
  const single = /^Y(\d{1,3})$/u.exec(code)
  return single ? [years(Number(single[1])), `${single[1]} ${single[1] === '1' ? 'year' : 'years'}`] : undefined
}

/** The name of a dimension, or null when only its code is known. */
export const axisName = (axis: string, locale: string): string | null => pick(AXES.get(axis), locale)

/** The name of a code, or null when only the code is known. */
export function codeName(axis: string, code: string, locale: string): string | null {
  if (code === 'TOTAL') return 'Total'
  if (PLACE_AXES.has(axis)) {
    const place = countryName(code)
    return place === code ? pick(PLACES.get(code), locale) : place
  }
  if (axis === 'age') return pick(ageName(code), locale)
  return pick(CODES[axis]?.get(code), locale)
}
