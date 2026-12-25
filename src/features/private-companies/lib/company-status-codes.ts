/**
 * The ONRC lifecycle status codes the hub reads by name.
 *
 * The full nomenclature lives on the server and arrives as labels; these are
 * the ones the page addresses directly, to headline a figure or to build a
 * directory link. Kept here rather than inline so the hub and the directory
 * cannot drift apart on what "active" means.
 */
export const STATUS_ACTIVE = '1048'
export const STATUS_STRUCK_OFF = '1084'
/** Activity temporarily interrupted (întrerupere temporară de activitate). */
export const STATUS_SUSPENDED = '1074'

/**
 * The notes in a firm's file that say nothing of its end, by the register's own names (its list of 18 December 2024). The register keeps them beside
 * the codes of a firm's life. Not here: a note that tells of a dissolution, a removal, a liquidator or a merger, or of what the law ends a firm for
 * (no administrator, no seat, a term that has run out, accounts not filed), a seizure of its goods, and one whose sense is in doubt.
 */
export const FILE_NOTES: Readonly<Record<string, string>> = {
  '2056': 'dosar trimis la tribunal spre soluționare',
  '2065': 'mandat administratori expirat',
  '2067': 'capital neechilibrat',
  '2069': 'sediu expirat',
  '2070': 'mandat cenzori expirat',
  '2072': 'sechestru părți sociale/acțiuni deținute de unul sau mai mulți asociați/acționari',
  '2075': 'autorizație nepreschimbată în termenul legal',
  '2079': 'valabilitate mandat administratori nespecificată',
  '2080': 'certificat de înmatriculare preschimbat',
  '2081': 'este menționat un recurs/sunt menționate recursuri',
  '2085': 'valabilitate mandat cenzori nespecificată',
  '2097': 'capital neechilibrat ca urmare a denominării cf. Legii nr. 101/2005',
  '2104': 'este menționată o opoziție/sunt menționate opoziții',
  '2118': 'înregistrare depunere cerere de intervenție și transmitere dosar integral la tribunal',
  '2119': 'înregistrare depunere plângere și transmitere dosar integral la tribunal',
  '2127': 'răspundere penală cf. Legii 286/2009, Legii 135/2010',
  '2128': 'pierdere, la data de 31.12.2014, a calității de microîntreprindere aparținând întreprinzătorului debutant',
  '2129': 'instituire ipotecă mobiliară asupra părților sociale/acțiunilor',
  '2131': 'ridicare sechestru instituit asupra tuturor bunurilor mobile și imobile',
  '2133': 'ridicare confiscare specială conform Cod Penal',
  '2135': 'este menționat un apel',
  '2136': 'pierdere, la data de 31.12.2015, a calității de microîntreprindere aparținând întreprinzătorului debutant',
  '2138': 'ridicare ipotecă asupra fondului de comerț',
  '2140': 'pierdere, la data de 31.12.2016, a calității de microîntreprindere aparținând întreprinzătorului debutant',
  '2141': 'pierdere, la data de 31.12.2017, a calității de microîntreprindere aparținând întreprinzătorului debutant',
}

/**
 * Every status of the insolvency procedure: insolvency, judicial
 * reorganisation, bankruptcy, and the two "under Law 85/2014 / 85/2006"
 * flags. The hub links these to the directory, whose status filter matches
 * ANY public observation of a code in the pinned ONRC edition
 * (`scripts/generate-companies-hub-snapshot.mjs` still reads this array).
 */
export const INSOLVENCY_STATUSES = ['1107', '1057', '1139', '1083', '1070']

/** Dissolution in each of its ONRC forms (plain, judicial, by law), and liquidation. */
export const DISSOLUTION_STATUSES = ['1049', '1113', '1120', '1145', '1098', '1109', '1052']
