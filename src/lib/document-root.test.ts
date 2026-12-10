import { afterEach, describe, expect, it } from 'vitest'
import { setRootLang, setRootTheme } from './document-root'

const root = document.documentElement

/** The attribute writes `<html>` receives while `write` runs; a write of an unchanged value counts too. */
function writesDuring(write: () => void): string[] {
  const observer = new MutationObserver(() => undefined)
  observer.observe(root, { attributes: true })
  write()
  const records = observer.takeRecords()
  observer.disconnect()
  return records.map((record) => record.attributeName ?? '')
}

afterEach(() => {
  root.removeAttribute('lang')
  root.className = ''
})

describe('setRootLang', () => {
  it('leaves `lang` alone when the server already wrote it: rewriting it restyles the whole document', () => {
    root.setAttribute('lang', 'ro')
    expect(writesDuring(() => setRootLang('ro'))).toEqual([])
  })

  it('writes a language that changed', () => {
    root.setAttribute('lang', 'ro')
    expect(writesDuring(() => setRootLang('en'))).toEqual(['lang'])
    expect(root.lang).toBe('en')
  })
})

describe('setRootTheme', () => {
  it('leaves the class alone when it is already the theme', () => {
    root.className = 'light'
    expect(writesDuring(() => setRootTheme('light'))).toEqual([])
  })

  it('swaps the other theme for this one', () => {
    root.className = 'light'
    setRootTheme('dark')
    expect(root.className).toBe('dark')
  })

  it('cleans up a root that carries both', () => {
    root.className = 'light dark'
    setRootTheme('light')
    expect(root.className).toBe('light')
  })

  it('adds the theme to a root with none, keeping other classes', () => {
    root.className = 'font-sans'
    setRootTheme('dark')
    expect(root.className).toBe('font-sans dark')
  })
})
