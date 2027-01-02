import { domAnchorForPath } from '../lib/tldf/nod-resolve'
import type { RenderedProvision } from './legislation-webmcp-tools'

/** The Portal's notes and amendment notes: apparatus about the text, not its words. */
const NOTES = '[data-kind="nota"], [data-annotation="amendment_note"]'
const REPEALED = '[data-repealed]'

/** What `selector` finds in `root`, without what stands inside another one found: a note inside a note is one note. */
function outermost(root: Element, selector: string): Element[] {
  const found = [...root.querySelectorAll(selector)]
  return found.filter((one) => !found.some((other) => other !== one && other.contains(one)))
}

/**
 * The words of the block at `path` in the act's text on screen (`#reader-content`, where the reader gives every block
 * the id `tldf-{path}`), whitespace folded, the notes inside it left out and counted. Null when that block is not
 * rendered: its part of a long text has not loaded, or the path names nothing in this text. Reads the page; fetches
 * nothing.
 *
 * The reader says that a block is repealed with a word that is drawn, not written, and with `data-repealed` on the block
 * itself. The quote says it in words: `repealMark` is `whole` when the block, or one that holds it, is marked; `in-part`
 * when only passages inside it are, each then between `[repealed]` and `[/repealed]`. `no-mark` says nothing about the
 * passage: not every repeal is marked in the texts (the data session, 31 December 2026). A block that is a note, or
 * stands in one, is no provision (`isNote`).
 */
export function readRenderedProvision(path: string, doc: Document = document): RenderedProvision | null {
  const element = doc.getElementById(domAnchorForPath(path))
  if (element === null || element.closest('#reader-content') === null) return null
  const copy = element.cloneNode(true) as Element
  const notes = outermost(copy, NOTES)
  for (const note of notes) note.remove()
  const whole = element.closest(REPEALED) !== null
  const passages = whole ? [] : outermost(copy, REPEALED)
  for (const passage of passages) {
    passage.prepend(' [repealed] ')
    passage.append(' [/repealed] ')
  }
  return {
    text: (copy.textContent ?? '').replace(/\s+/gu, ' ').trim(),
    notesOmitted: notes.length,
    repealMark: whole ? 'whole' : passages.length > 0 ? 'in-part' : 'no-mark',
    isNote: element.closest(NOTES) !== null,
  }
}
