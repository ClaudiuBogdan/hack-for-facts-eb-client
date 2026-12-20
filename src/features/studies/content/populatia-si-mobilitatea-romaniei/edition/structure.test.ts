import { describe, expect, it } from 'vitest'
import { approvedChapters, decemberAnchors, navigationFor } from './structure'
import { navigation } from './outline'
import evidence from './evidence'
import { panels } from './panels'
import { revisions } from './revisions'

const revised = navigationFor(approvedChapters)

describe('Four-part reading directory', () => {
  it('keeps eight ordered chapters between the introduction and conclusions', () => {
    expect(revised.anchors).toHaveLength(10)
    expect(revised.anchors[0]).toBe('inceput')
    expect(revised.anchors[revised.anchors.length - 1]).toBe('ce-am-aflat-despre-românia')
    expect(approvedChapters.map((chapter) => chapter.number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8])
    expect(approvedChapters.map((c) => revised.partHeading(c.number)).filter(Boolean)).toEqual([
      'I. Populația României',
      'II. Orașele și satele României',
      'III. Viața de zi cu zi',
      'IV. Administrația și comunitățile',
    ])
    expect(() => navigationFor(approvedChapters.slice(1))).toThrow()
    expect(revised.methods).toHaveLength(10)
    for (const id of revised.methods ?? []) expect(evidence.some((note) => note.id === id), id).toBe(true)
    const targets = [...Object.keys(panels), 'servicii']
    for (const id of revised.stories ?? []) expect(targets).toContain(id)
  })

  it('offers every December fragment exactly once, including before hydration', () => {
    for (const directory of [navigation, revised]) {
      const targets = [...directory.anchors, ...directory.aliases.flat()]
      expect(new Set(targets).size).toBe(targets.length)
      for (const [i, id] of decemberAnchors.entries()) {
        const n = directory.fromDecember(i)
        expect([directory.anchors[n], ...directory.aliases[n]]).toContain(id)
      }
    }
  })

  it('resolves old methodology labels and separates the topics of split chapters', () => {
    expect(revised.reference(['Capitolul 10', '?v=studiu#' + decemberAnchors[10]])).toEqual([
      'Capitolul 8', '?v=studiu#' + revised.anchors[8],
    ])
    expect(revised.reference(['Studiul integral', '?v=studiu#inceput'])).toEqual(['Studiul integral', '?v=studiu#inceput'])
    expect(revised.fromDecember(3)).toBe(2)
    expect(revised.fromDecember(3, 'copii-și-școli')).toBe(5)
    expect(revised.fromDecember(8, 'locul-de-muncă')).toBe(5)
    expect(revised.fromDecember(8)).toBe(6)
    expect(revised.fromDecember(9)).toBe(3)
    expect(revised.fromDecember(10, 'bugete')).toBe(7)
    expect(revised.fromDecember(10, 'ce-am-verificat-despre-spitale')).toBe(8)
    expect(panels.spitale[1]).toBe(8)
    expect(panels.access[1]).toBe(8)
    expect(revised.stories?.[6]).toBe('servicii')
    expect(revised.fromDecember(10)).toBe(8)
    for (const n of [...revisions.map((r) => r.n), ...Object.values(panels).map((p) => p[1])]) {
      expect(n).toBeGreaterThan(0)
      expect(n).toBeLessThan(navigation.anchors.length - 1)
    }
  })
})
