import { describe, expect, it, vi } from 'vitest'

// the prototype's own number formats, watched: nothing may be formatted while the module loads
const { formatted } = vi.hoisted(() => ({ formatted: { count: 0 } }))
vi.mock('./analytics.model', async (importOriginal) => {
  const model = await importOriginal<typeof import('./analytics.model')>()
  return {
    ...model,
    fmt: (n: number) => {
      formatted.count += 1
      return model.fmt(n)
    },
    pct: (x: number, digits?: number) => {
      formatted.count += 1
      return model.pct(x, digits)
    },
  }
})

describe('the analysis prototype\'s notes', () => {
  it('are written when a page renders, never as the module loads, and say the stock as the page does', async () => {
    const pages = await import('./analytics.pages')
    expect(formatted.count).toBe(0)
    const notes = pages.prototypeNotes().join('\n')
    expect(formatted.count).toBeGreaterThan(0)
    expect(notes).toContain('actele care stau singure, încadrate ferm, de cinci feluri: reguli noi, norme de aplicare, parametri periodici, acorduri internaționale, organizarea instituțiilor')
    expect(notes).not.toContain('care stabilesc reguli și stau singure')
  })
})
