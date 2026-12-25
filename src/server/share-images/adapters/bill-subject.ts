import { foldText } from '@/features/parliament/lib/text-fold'
// What a bill is about, short enough for a card: the bill's own title without the words every title begins with. Each step only
// leaves out what a reader does not need to know what is voted; none says anything the title does not.

const CEDILLA: Readonly<Record<string, string>> = { ş: 'ș', Ş: 'Ș', ţ: 'ț', Ţ: 'Ț', ã: 'ă', Ã: 'Ă' }

/** The title as Romanian is written today: comma letters, a space after „nr." and „art.", one kind of quotes. */
function tidy(title: string): string {
  return title
    .normalize('NFC')
    .replace(/[şŞţŢãÃ]/gu, (letter) => CEDILLA[letter]!)
    .replace(/\s+/gu, ' ')
    .replace(/(?<=\p{Ll})(?=nr\.\s?\d)/gu, ' ')
    .replace(/(?<=\d)\s?\/\s?(?=\d{4}\b)/gu, '/')
    .replace(/\b(nr|art|alin|lit|pct)\.\s*(?=[\dIVX(a-z])/giu, '$1. ')
    .replace(/,,(?=\p{L})/gu, '„')
    .replace(/„([^„”"]*)"/gu, '„$1”')
    .replace(/\s+([,;])/gu, '$1')
    .trim()
    .replace(/[.;,]+$/u, '')
}

/** „Proiect de Lege privind …", „Propunere legislativă pentru …": what kind of paper it is, which the card says elsewhere or not at all. */
const HEAD = /^(?:(?:proiect(?:ul)?\s+de\s+lege|propunere(?:a)?\s+legislativ[ăa])[\s:–-]*(?:(?:pentru|privind|cu privire la|referitoare? la)\s+)?|(?:proiectul\s+legii|legea?)\s+(?:(?:pentru|privind)\s+|(?=de\s)))/iu
/** „Proiectul Legii asistenței sociale": a law by its name, in the genitive. */
const NAMED_LAW = /^proiectul\s+legii\s+(?=\p{Ll}+(?:ei|ii|lui|lor)(?:\s|$))/iu
/** „aprobare a", „modificare și completare a": the noun as a title begins with it. */
const BARE_NOUN = /^(?:de\s+)?(\p{L}+[ai]re)(\s+(?:și|si)\s+\p{L}+[ai]re)?\s+al?\s+/iu

/** Acts by the short names everybody uses: „OUG 15/2015", „Legii 227/2015". */
function shortNames(text: string): string {
  return text
    .replace(/Ordonan(?:ț|t)(?:a|ei|elor|ele)\s+de\s+urgen(?:ț|t)[ăa](?:\s+(?:a\s+)?Guvernului(?:\s+României)?)?/giu, 'OUG')
    .replace(/Ordonan(?:ț|t)(?:a|ei)\s+Guvernului(?:\s+României)?/giu, 'OG')
    .replace(/\bLEG(EA|II)\b/gu, (_, end: string) => `Leg${end.toLowerCase()}`)
    .replace(/\b(Leg(?:ea|ii))\s+Cadru\b/giu, '$1-cadru')
    .replace(/\bO\.\s?U\.\s?G\./gu, 'OUG')
    .replace(/\bO\.\s?G\./gu, 'OG')
    .replace(/\b(Leg(?:ea|ii)(?:-cadru)?|OUG|OG|Hotărâr(?:ea|ii) Guvernului)\s+nr\.\s*(\d+)\s+din\s+(?:\d{1,2}\s+\p{L}+\s+)?(\d{4})/giu, '$1 $2/$3')
    .replace(/\b(Leg(?:ea|ii)(?:-cadru)?|OUG|OG)\s+nr\.\s*(?=\d+\/\d{4})/giu, '$1 ')
}

const ACT = String.raw`(?:Legea(?:-cadru)?|OUG|OG|Codul)`
/** „art. 597 alin. (2) și (8)": the articles of an act. */
const ARTICLES = String.raw`((?:art|alin|lit|pct|anex|titl|capitol|sec[țt]iun|paragraf|punct|tabel|unor (?:articole|prevederi|dispozi[țt]ii)|articol|litere)[^;]{0,220}?)`
const CHANGE = String.raw`(?:modificarea|completarea)`
/** Another thing done, or another act, among the articles: then what stands before them and the act after them do not belong together. */
const APART = /\b(?:modific|complet|abrog|suspend|prorog|aprob|resping)\p{L}*\b|\b(?:Leg(?:e|ea|ii|ilor|ile)|OUG|OG|Codul(?:ui)?|Ordonan\p{L}+|Hotărâr\p{L}+)\b/iu
/** „modificarea art. 597 alin. (2) din Legea 135/2010": to change an article is to change its act. */
const DETAIL = new RegExp(String.raw`\b(${CHANGE}(?:\s+(?:și|si)\s+${CHANGE})?)\s+${ARTICLES}\s+(?:din|la|al|ale|a)\s+(${ACT})(?=\s)`, 'iu')
/** „abrogarea art. 35 lit. e) din Legea 45/1994": to repeal an article is not to repeal its act, nor to suspend it or give it a longer term. */
const PARTLY = new RegExp(String.raw`\b((?:abrogarea|suspendarea|prorogarea)(?:\s+aplicării)?)\s+${ARTICLES}\s+(?:din|la|al|ale|a)\s+(?=${ACT}\s)`, 'iu')
const GENITIVE: Readonly<Record<string, string>> = { legea: 'Legii', 'legea-cadru': 'Legii-cadru', codul: 'Codului' }

const capital = (text: string) => text.charAt(0).toLocaleUpperCase('ro-RO') + text.slice(1)

/** „OUG 155/2001", „art. 7", „Legii nr. 292/2011": an act and its number, an article and its own, stay on one line. */
const kept = (text: string) => text.replace(/\b(OUG|OG|Leg(?:ea|ii)(?:-cadru)?)\s(?=\d)/gu, '$1\u00a0').replace(/\b(nr|art|alin|lit|pct)\.\s/giu, '$1.\u00a0')

/** To complete a law is to change it; but the name of an ordinance is its own. */
const CHANGED = /^(?:modificarea\s+(?:și|si)\s+completarea|completarea\s+(?:și|si)\s+modificarea)\b/iu
/** „și pentru abrogarea Legii 264/2004": the title begins with „pentru", which the subject has left out, and so it goes before a further act with its number. */
const LEFT_OVER = /(\s(?:și|si)|,)\s+pentru\s+(?=(?:modificarea|completarea|abrogarea|prorogarea|suspendarea|aprobarea|ratificarea)\b[^,;]{0,160}?\d\/\d{4})/giu
/** But not after an act: what follows it may be its own name, „Legea 343/2006 pentru modificarea Legii 571/2003". */
const ANY_ACT = /\b(?:Leg\p{L}+|OUG|OG|Cod\p{L}*|Ordonan\p{L}+|Hotărâr\p{L}+)\b/iu
const joined = (text: string) => text.replace(LEFT_OVER, (whole, before: string, at: number) => (ANY_ACT.test(text.slice(0, at)) ? whole : `${before} `))

/** The number of a law that has a name: „Legii învățământului preuniversitar nr. 198/2023", „Legii 227/2015 privind Codul fiscal". */
const NUMBERED = [/\b(Leg(?:ea|ii) (?!nr)[^,;]{4,80}?) nr\. \d+\/\d{4}/iu, /\b(Leg(?:ea|ii)(?:-cadru)?) \d+\/\d{4}(?= privind)/iu] as const

/** Where a title may end and still be a whole thought: before what is added to it or how long it holds, but not within a list of nouns („înființarea, organizarea …"). */
const ADDED = /(?:\s\((?=\p{Lu}\p{Ll}+\s)|,\s(?!\p{L}+rea\b)|\sîn perioada\s(?=\d)|;\s|(?<!precum)\s(?:și|si)\s(?=pentru\s)|,?\sprecum\s(?:și|si)\s)/gu

/** What no cut ends after: where an act was signed or printed and that it was changed since, which says no more; and articles before their act is named. */
const EMPTY = /,\s(?:republicat|publicat|încheiat|cu modific|pe de o parte)|\s(?:semnat|adoptat)[ăe]?\s|\b(?:art|alin|pct)\.\s(?!.*\b(?:Leg|OUG|OG|Cod|Decret|Regulament|Program))/iu

/**
 * The words a subject may begin with. A title that gives another one, or one of them misspelt, has a form the rules above do not know:
 * then the official title stands as it is.
 */
const BEGINNINGS = new Set(
  `Modificarea Completarea Aprobarea Respingerea Abrogarea Suspendarea Prorogarea Prelungirea Ratificarea Aderarea Acceptarea Adoptarea Înființarea Reînființarea
  Desființarea Instituirea Constituirea Crearea Organizarea Reorganizarea Comasarea Transformarea Declararea Proclamarea Consacrarea Recunoașterea Conferirea
  Transmiterea Trecerea Preluarea Transferul Vânzarea Darea Retrocedarea Restituirea Despăgubirea Acordarea Alocarea Decontarea Subvenționarea Finanțarea Plata
  Stabilirea Reglementarea Interzicerea Limitarea Plafonarea Asigurarea Stimularea Exercitarea Autorizarea Abilitarea Promovarea Prevenirea Combaterea Sancționarea
  Schimbarea Protejarea Protecția Îngrijirea Anularea Eliminarea Introducerea Creșterea Reducerea Diminuarea Majorarea Extinderea Îmbunătățirea Consolidarea Dezvoltarea
  Sprijinirea Sprijinul Susținerea Facilitarea Alegerea Numirea Învestirea Controlul Verificarea Supravegherea Gestionarea Administrarea Obligativitatea Obligația
  Scutirea Exonerarea Impozitarea Taxarea Participarea Parteneriatul Cooperarea Serviciile Serviciul Utilizarea Exploatarea Producerea Comercializarea Amenajarea
  Întreținerea Revizuirea Activitatea Funcționarea Aplicarea Implementarea Punerea Realizarea Executarea Transpunerea Interpretarea Clasificarea Înregistrarea
  Responsabilitatea Deconspirarea Digitalizarea Transparența Statutul Regimul Codul Legea Programul Fondul Sistemul Salarizarea Medierea Insolvența Dialogul Unirea
  Amnistia Grațierea Transportul Transporturile Învățământul Unele Măsuri Măsurile`.split(/\s+/u),
)

/** The small figure of „art. 29¹", which the source prints beside the large one: „art. 29 1", „alin.(2 1 )". */
export const SMALL_FIGURE = /\d\s\d+\s?\)|\b(?:art|alin|pct|lit|articol\w*|alineat\w*)[.\s]*\(?\d+\s\d/iu

/** „Modificarea și completarea unor acte normative": which ones, the bill's own title may say. */
const NAMELESS = /^\p{L}+(?: și \p{L}+)? unor acte normative$/u
const letters = (text: string) => foldText(text).replace(/[^a-z0-9]/gu, '')
/** Whether a card's subject says a title that the record prints, or goes on where the record cuts it off. */
export const saysTitle = (subject: string, printed: string): boolean => letters(subject).startsWith(letters(billSubjects(printed)[0] ?? ''))
/** The subject by the title of the text that was adopted, where the record gives one and it begins as a title does; else by the bill's own. */
export function subjectsAsAdopted(title: string, adopted: string | null): readonly string[] {
  const subjects = adopted ? billSubjects(adopted) : []
  // The same words, but for their marks: the bill's own are the more careful.
  if (letters(subjects[0] ?? '') === letters(billSubjects(title)[0] ?? '')) return billSubjects(title)
  return subjects[0] && !NAMELESS.test(subjects[0].replace(/\u00a0/gu, ' ')) && BEGINNINGS.has(subjects[0].split(/[\s,]/u)[0]!) ? subjects : billSubjects(title)
}

/**
 * The subject in several lengths, the fullest first; the card takes the first that fits. Each leaves out one thing more: the articles
 * a bill touches, that it also completes what it changes, the number of a law that has a name, and at last one thought after another from
 * its end, which is then an ellipsis. `stance`: what the text of a bill on an ordinance says of it now, where the title may say the other thing;
 * none when the title does not begin with it.
 */
export function billSubjects(title: string, stance?: 'approves' | 'rejects'): readonly string[] {
  const text = shortNames(tidy(title))
  const bare = NAMED_LAW.test(text) ? `Legea ${text.replace(NAMED_LAW, '')}` : text.replace(HEAD, '') || text
  const named = capital(bare.replace(BARE_NOUN, (_, first: string, second: string | undefined) => `${first}a${second ? `${second}a` : ''} `))
  const whole = stance ? named.replace(/^(?:Aprobarea|Respingerea)\b/u, stance === 'rejects' ? 'Respingerea' : 'Aprobarea') : named
  if (stance && !/^(?:Aprobarea|Respingerea)\s/u.test(whole)) return []
  if (!BEGINNINGS.has(whole.split(/[\s,]/u)[0]!)) return [kept(text)]
  const steps: readonly ((from: string) => string)[] = [
    (from) =>
      from
        .replace(PARTLY, (whole, verb: string, articles: string) => (APART.test(articles) ? whole : `${verb} unor prevederi din `))
        .replace(DETAIL, (whole, verb: string, articles: string, act: string) => (APART.test(articles) ? whole : `${verb} ${GENITIVE[act.toLowerCase()] ?? act}`)),
    (from) => from.replace(CHANGED, 'Modificarea'),
    (from) => NUMBERED.reduce((last, pattern) => last.replace(pattern, '$1'), from),
  ]
  const lengths = steps.reduce<string[]>((all, step) => [...all, step(all[all.length - 1]!)], [whole])
  const plain = lengths[lengths.length - 1]!
  const cuts = [...plain.matchAll(ADDED)].reverse().flatMap(({ index }) => (index >= 30 && !EMPTY.test(plain.slice(0, index)) ? [`${plain.slice(0, index)}…`] : []))
  // Rather no article than one whose number nobody can read.
  return [...new Set([...lengths, ...cuts].map(joined))].map(kept).filter((subject) => !SMALL_FIGURE.test(subject))
}
