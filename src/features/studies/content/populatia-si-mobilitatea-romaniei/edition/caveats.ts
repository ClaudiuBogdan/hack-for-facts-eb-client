import { captions } from './captions'
import type { panels } from './panels'

type Key = keyof typeof panels

// The sentences that say what a chart does not measure stay visible under it on the synthesis page;
// the rest of the note waits behind „Note și surse”. Each entry is the start of a sentence in the note.
const CAVEATS: Partial<Record<Key, string>> = {
  work: 'Frecvența deplasărilor nu este cunoscută',
  judete: 'Datele nu arată cât de des',
  sate: 'Diferența nu dovedește',
  spitale: 'Nu măsurăm deplasări reale',
  d12: 'Diferența dintre ponderi nu măsoară',
  d16: 'Repartizarea nu confirmă',
  history: 'Din diferențe nu aflăm',
  d05: 'Din aceste date nu aflăm',
}

export const caveatKeys = Object.keys(CAVEATS) as Key[]

/** The caveat sentence, word for word from the chart's note, or null. The test asserts each one is found. */
export function caveatOf(key: Key): string | null {
  const start = CAVEATS[key]
  if (!start) return null
  const note: string = captions[key].note ?? ''
  return note.replace(/([.!?])\s+/gu, '$1\0').split('\0').find((sentence) => sentence.startsWith(start)) ?? null
}
