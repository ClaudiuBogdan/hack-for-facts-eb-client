import { domAnchorForPath } from '../lib/tldf/nod-resolve'
import type { RenderedProvision } from './legislation-webmcp-tools'

/** The Portal's notes and amendment notes: apparatus about the text, not its words. */
const NOTES = '[data-kind="nota"], [data-annotation="amendment_note"]'

/**
 * The words of the block at `path` in the act's text on screen (`#reader-content`, where the reader gives every block
 * the id `tldf-{path}`), whitespace folded, the notes inside it left out and counted. Null when that block is not
 * rendered: its part of a long text has not loaded, or the path names nothing in this text. Reads the page; fetches
 * nothing.
 */
export function readRenderedProvision(path: string, doc: Document = document): RenderedProvision | null {
  const element = doc.getElementById(domAnchorForPath(path))
  if (element === null || element.closest('#reader-content') === null) return null
  const copy = element.cloneNode(true) as Element
  const notes = [...copy.querySelectorAll(NOTES)]
  // A note inside a note is one note.
  const outer = notes.filter((note) => !notes.some((other) => other !== note && other.contains(note)))
  for (const note of outer) note.remove()
  return { text: (copy.textContent ?? '').replace(/\s+/gu, ' ').trim(), notesOmitted: outer.length }
}
