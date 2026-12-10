import { readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * The maps pages' words in the two catalogues, kept by hand (no extract run): each text once, in both languages, in
 * the site's Romanian („tu”, „serie de date”). Each later task of the rebuild appends the folders and files it adds.
 */
export const CHECKED_SOURCES: readonly string[] = [
  'src/features/maps-hub/',
  'src/features/advanced-map-analytics/components/map-editor-series-link.tsx',
  // The series page (Task 10): the whole feature folder, its parts and the texts its helpers give.
  'src/features/advanced-map-datasets/',
  // The map editor's bar, Detalii and Versiuni (Task 11).
  'src/features/advanced-map-analytics/components/map-editor-bar.tsx',
  'src/features/advanced-map-analytics/components/map-details-sheet.tsx',
  'src/features/advanced-map-analytics/components/map-editor-versions-dialog.tsx',
  // The map editor's left panel (Task 12): its top, its section heads and light rows, and the sections it redrew.
  'src/features/advanced-map-analytics/components/map-panel-top.tsx',
  'src/components/maps/advanced-map-analytics/panel-section-head.tsx',
  'src/components/maps/advanced-map-analytics/panel-list-row.tsx',
  'src/components/maps/advanced-map-analytics/advanced-map-analytics-series-panel.tsx',
  'src/components/maps/advanced-map-analytics/advanced-map-analytics-bins-panel.tsx',
  'src/components/maps/advanced-map-analytics/advanced-map-analytics-bins-preset-list-item.tsx',
  'src/components/maps/advanced-map-analytics/advanced-map-analytics-value-filters-panel.tsx',
  // The place details on the map's right (Task 13).
  'src/features/advanced-map-analytics/components/map-analytics-entity-details-panel.tsx',
]

/** Texts of the maps pages whose source sits outside the checked folders, with their Romanian (R13, verbatim). */
const PINNED_RO: Readonly<Record<string, string>> = {
  'Maps – Transparenta.eu': 'Hărți – Transparenta.eu',
  'Data series – Transparenta.eu': 'Serii de date – Transparenta.eu',
  'New data series – Transparenta.eu': 'Serie nouă – Transparenta.eu',
  'Map – Transparenta.eu': 'Hartă – Transparenta.eu',
  'New map – Transparenta.eu': 'Hartă nouă – Transparenta.eu',
  'Go to Maps': 'Mergi la Hărți',
  'Go to Data series': 'Mergi la Serii de date',
  "It may have been deleted, or the link is wrong or leads to someone else's map. Your maps are all in the list.":
    'Poate a fost ștearsă, sau linkul e greșit ori duce la harta altcuiva. Hărțile tale sunt toate în listă.',
  "It may have been deleted, or the link is wrong or leads to someone else's series. Your series, and drafts, are all in the list.":
    'Poate a fost ștearsă, sau linkul e greșit ori duce la seria altcuiva. Seriile tale, și ciornele, sunt toate în listă.',
  // maps-parts.tsx
  Private: 'Privată',
  Unlisted: 'Nelistată',
  Public: 'Publică',
  Draft: 'Ciornă',
  Unsaved: 'Nesalvată',
  Saved: 'Salvată',
  'Unsaved changes': 'Modificări nesalvate',
  'Saving…': 'Se salvează…',
  'Not saved': 'Nu s-a salvat',
  'today, {time}': 'azi, {time}',
  'yesterday, {time}': 'ieri, {time}',
  // map-editor-bar.tsx and map-editor-series-link.tsx (R13-C1)
  Maps: 'Hărți',
  'Back to Maps': 'Înapoi la Hărți',
  'Open the public map': 'Deschide harta publică',
  'Open the public map “{title}”': 'Deschide harta publică „{title}”',
  'All your data series': 'Toate seriile tale de date',
  // map-analytics-workspace.tsx: a new group set's name, saved in the author's language (Task 13).
  'Groups {n}': 'Grupuri {n}',
}

/**
 * Formal address: „dvs.”, „dumneavoastră”, „vă”, the auxiliary „ați”, and the formal verbs a page's text would use
 * (an explicit list: ordinary plurals such as „angajați”, „deputați”, „candidați” end the same way). Then the words the
 * site does not use for a series.
 */
const FORMAL_WORDS = [
  'dvs',
  'dumneavoastră',
  'vă',
  'ați',
  'aveți',
  'doriți',
  'puteți',
  'sunteți',
  'trebuiți',
  'vreți',
  'adăugați',
  'alegeți',
  'apăsați',
  'căutați',
  'citiți',
  'completați',
  'confirmați',
  'continuați',
  'copiați',
  'creați',
  'deschideți',
  'descărcați',
  'editați',
  'exportați',
  'faceți',
  'folosiți',
  'găsiți',
  'importați',
  'introduceți',
  'închideți',
  'încărcați',
  'încercați',
  'lipiți',
  'mergeți',
  'modificați',
  'mutați',
  'partajați',
  'păstrați',
  'publicați',
  'reîncercați',
  'renunțați',
  'reveniți',
  'salvați',
  'scrieți',
  'selectați',
  'schimbați',
  'ștergeți',
  'trimiteți',
  'vedeți',
  'verificați',
]
const WRONG_ROMANIAN = new RegExp(`(?<!\\p{L})(${FORMAL_WORDS.join('|')})(?!\\p{L})|set(ul|uri|urile|urilor)? de date|dataset`, 'iu')

/** The message forms `literalMessages` does not read: a text in one would escape the guard. */
const UNREAD_MESSAGE_FORM = /<Trans\b|(?<![\w.$])(?:t|msg|defineMessage)\(\s*\{/

const ROOT = process.cwd()

type Entry = { readonly msgid: string; readonly msgstr: string; readonly references: readonly string[] }

function unquote(line: string): string {
  return JSON.parse(line.trim()) as string
}

/** The active entries of a `.po` catalogue without a context (obsolete `#~` ones left out), multi-line strings joined. */
function readCatalogue(locale: 'en' | 'ro'): readonly Entry[] {
  const text = readFileSync(path.join(ROOT, `src/locales/${locale}/messages.po`), 'utf8')
  const entries: Entry[] = []
  for (const block of text.split(/\n\s*\n/)) {
    const lines = block.split('\n')
    const references = lines.filter((line) => line.startsWith('#: ')).flatMap((line) => line.slice(3).trim().split(/\s+/))
    // A message with a context is another message: a literal t`…` (the only form the checked sources use) has none.
    if (lines.some((line) => line.startsWith('msgctxt '))) continue
    let field: 'msgid' | 'msgstr' | 'other' | null = null
    const parts: Record<'msgid' | 'msgstr' | 'other', string[]> = { msgid: [], msgstr: [], other: [] }
    for (const line of lines) {
      if (line.startsWith('#')) continue
      const start = /^(msgctxt|msgid_plural|msgid|msgstr(?:\[\d+\])?) (".*")$/.exec(line)
      if (start) {
        field = start[1] === 'msgid' ? 'msgid' : start[1] === 'msgstr' ? 'msgstr' : 'other'
        parts[field].push(unquote(start[2]))
      } else if (field && line.startsWith('"')) {
        parts[field].push(unquote(line))
      }
    }
    if (parts.msgid.length === 0) continue
    const msgid = parts.msgid.join('')
    if (msgid === '') continue
    entries.push({ msgid, msgstr: parts.msgstr.join(''), references })
  }
  return entries
}

function listSources(prefix: string): readonly string[] {
  const absolute = path.join(ROOT, prefix)
  const stat = statSync(absolute, { throwIfNoEntry: false })
  if (!stat) {
    // A file-name prefix („components/series-”): the files of its folder whose names start with it.
    const folder = path.posix.dirname(prefix)
    const start = path.posix.basename(prefix)
    return readdirSync(path.join(ROOT, folder), { encoding: 'utf8' })
      .filter((file) => file.startsWith(start) && /\.(ts|tsx)$/.test(file) && !/\.test\.tsx?$/.test(file))
      .map((file) => path.posix.join(folder, file))
  }
  if (stat.isFile()) return [prefix]
  return readdirSync(absolute, { recursive: true, encoding: 'utf8' })
    .filter((file) => /\.(ts|tsx)$/.test(file) && !/\.test\.tsx?$/.test(file))
    .map((file) => path.posix.join(prefix, file.split(path.sep).join('/')))
}

/**
 * The source texts of `t`…``, `msg`…`` (an identifier `${name}` read as `{name}`; a template with any other expression
 * is left out) and `plural(name, { … })` in a file.
 */
function literalMessages(source: string): readonly string[] {
  const messages: string[] = []
  for (const match of source.matchAll(/(?<![\w.$])(?:t|msg)`((?:[^`\\]|\\.)*)`/g)) {
    const body = match[1]
    const expressions = [...body.matchAll(/\$\{([^}]*)\}/g)].map((expression) => expression[1].trim())
    if (expressions.some((expression) => !/^[A-Za-z_$][\w$]*$/.test(expression))) continue
    messages.push(body.replace(/\$\{\s*([A-Za-z_$][\w$]*)\s*\}/g, '{$1}').replace(/\\(.)/g, '$1'))
  }
  for (const match of source.matchAll(/(?<![\w.$])plural\(\s*([A-Za-z_$][\w$]*)\s*,\s*\{([^}]*)\}\s*\)/g)) {
    const forms = [...match[2].matchAll(/(\w+)\s*:\s*(['"])((?:(?!\2)[^\\]|\\.)*)\2/g)].map((form) => `${form[1]} {${form[3]}}`)
    messages.push(`{${match[1]}, plural, ${forms.join(' ')}}`)
  }
  return messages
}

const en = readCatalogue('en')
const ro = readCatalogue('ro')
const sources = CHECKED_SOURCES.flatMap(listSources)
const literals = [...new Set(sources.flatMap((file) => literalMessages(readFileSync(path.join(ROOT, file), 'utf8'))))]
const referenced = en.filter((entry) => entry.references.some((reference) => CHECKED_SOURCES.some((prefix) => reference.startsWith(prefix)))).map((entry) => entry.msgid)
const checked = [...new Set([...literals, ...referenced, ...Object.keys(PINNED_RO)])].sort()

const entriesOf = (catalogue: readonly Entry[], msgid: string) => catalogue.filter((entry) => entry.msgid === msgid)

describe('the maps pages’ catalogue entries', () => {
  it('finds the texts of the checked sources', () => {
    expect(sources.length).toBeGreaterThan(0)
    expect(sources).toEqual(expect.arrayContaining(['src/features/advanced-map-datasets/components/series-values-grid.tsx']))
    expect(literals).toEqual(expect.arrayContaining(['Unlisted', 'today, {time}']))
  })

  it('each checked msgid appears once per catalogue, with ro and en text, ro plurals one/few/other', () => {
    for (const msgid of checked) {
      const [enEntries, roEntries] = [entriesOf(en, msgid), entriesOf(ro, msgid)]
      expect(enEntries, `en: ${msgid}`).toHaveLength(1)
      expect(roEntries, `ro: ${msgid}`).toHaveLength(1)
      expect(enEntries[0].msgstr, `en: ${msgid}`).toBe(msgid)
      expect(roEntries[0].msgstr, `ro: ${msgid}`).not.toBe('')
      if (msgid.includes(', plural,')) {
        for (const form of ['one {', 'few {', 'other {']) expect(roEntries[0].msgstr, `ro plural: ${msgid}`).toContain(form)
      }
    }
  })

  it('gives the pinned texts their Romanian, verbatim', () => {
    for (const [msgid, text] of Object.entries(PINNED_RO)) expect(entriesOf(ro, msgid)[0]?.msgstr, msgid).toBe(text)
  })

  it('ro text of checked entries uses „tu” and „serie de date”', () => {
    for (const sample of [
      'Salvați seria',
      'Încercați din nou',
      'Puteți șterge seria oricând.',
      'Ați salvat harta.',
      'Vă rugăm să reîncercați',
      'Datele dvs.',
      'Harta dumneavoastră',
      'Setul de date',
      'set de date',
      'Un dataset',
    ]) {
      expect(sample, sample).toMatch(WRONG_ROMANIAN)
    }
    // Ordinary plurals end the same way: „angajați”, „deputați”, „candidați”, „poeți”, „uniți”.
    for (const sample of [
      'Salvează seria',
      'Serii de date',
      'Ce ai salvat azi',
      'Număr de angajați',
      'Deputați pe județe',
      'Candidați la primărie',
      'Salariați și asigurați',
      'Poeți uniți',
    ]) {
      expect(sample, sample).not.toMatch(WRONG_ROMANIAN)
    }
    for (const msgid of checked) {
      const text = entriesOf(ro, msgid)[0]?.msgstr ?? ''
      expect(text, msgid).not.toMatch(WRONG_ROMANIAN)
      expect(text, msgid).not.toContain('...')
    }
  })

  it('reads every text of the checked sources: none is in <Trans> or a t({ message }) the guard cannot read', () => {
    for (const sample of ['<Trans>Hărți</Trans>', "t({ message: 'Maps' })", "msg({ id: 'x' })"]) expect(sample).toMatch(UNREAD_MESSAGE_FORM)
    for (const sample of ['t`Maps`', "msg`Maps`", "plural(count, { one: '# map', other: '# maps' })", 'Transition']) expect(sample).not.toMatch(UNREAD_MESSAGE_FORM)
    for (const file of sources) expect(readFileSync(path.join(ROOT, file), 'utf8'), file).not.toMatch(UNREAD_MESSAGE_FORM)
  })

  it('every literal t`…` in the checked sources has an en entry', () => {
    for (const msgid of literals) expect(entriesOf(en, msgid).map((entry) => entry.msgstr), msgid).toEqual([msgid])
  })
})
