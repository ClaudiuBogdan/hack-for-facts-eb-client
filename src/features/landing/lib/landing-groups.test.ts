import { beforeEach, describe, expect, it, vi } from 'vitest'
import { LANDING_GROUPS, visibleGroups } from './landing-groups'

const mockMode = vi.hoisted(() => ({ features: false, study: 'draft' }))

vi.mock('@/config/feature-flags', () => ({ isFeatureEnabled: () => mockMode.features }))
vi.mock('@/features/studies/registry/study-index', () => ({ STUDY_INDEX: [{ slug: 'a', get status() { return mockMode.study } }] }))

const allEntries = LANDING_GROUPS.flatMap((group) => group.entries)
const count = (groups: ReturnType<typeof visibleGroups>) => groups.reduce((sum, group) => sum + group.entries.length, 0)

describe('visible landing groups', () => {
  beforeEach(() => {
    mockMode.features = false
    mockMode.study = 'draft'
  })

  it('leaves out every gated section while its gate is shut, and a group that leaves empty', () => {
    const gated = allEntries.filter((entry) => entry.gate !== undefined)
    expect(gated.length).toBeGreaterThan(0)

    const groups = visibleGroups()
    expect(count(groups)).toBe(allEntries.length - gated.length)
    for (const group of groups) expect(group.entries.length).toBeGreaterThan(0)
    // A group whose every entry is gated would not be listed at all.
    expect(groups.length).toBe(LANDING_GROUPS.filter((group) => group.entries.some((entry) => entry.gate === undefined)).length)
  })

  it('lists parliament with every flag off: it reads the live API', () => {
    expect(visibleGroups().flatMap((group) => group.entries).map((entry) => entry.to)).toContain('/parlament')
  })

  it('lists a gated section once its gate opens', () => {
    mockMode.features = true
    mockMode.study = 'published'
    expect(count(visibleGroups())).toBe(allEntries.length)
  })

  it('lists the studies only while one is published: a draft or a preview is not announced', () => {
    const offered = () => visibleGroups().flatMap((group) => group.entries).some((entry) => entry.to === '/studii')
    for (const status of ['draft', 'preview']) {
      mockMode.study = status
      expect(offered(), status).toBe(false)
    }
    mockMode.study = 'published'
    expect(offered()).toBe(true)
  })

  it('keeps the declared order', () => {
    const keys = visibleGroups().map((group) => group.key)
    expect(keys).toEqual(LANDING_GROUPS.map((group) => group.key).filter((key) => keys.includes(key)))
  })
})
