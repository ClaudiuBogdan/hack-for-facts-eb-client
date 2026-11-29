import { describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import { droppedSearchKeys, lazySchema } from './route-contract'

const build = () =>
  z.object({
    page: z.number().int().min(1).optional().catch(undefined),
    q: z.string().min(1),
  })

describe('lazySchema', () => {
  it('builds nothing until it is used, then builds once', () => {
    const factory = vi.fn(build)
    const schema = lazySchema(factory)
    expect(factory).not.toHaveBeenCalled()

    schema['~standard'].validate({ q: 'a' })
    schema.parse({ q: 'b' })
    schema.safeParse({ q: 'c' })
    schema.schema()
    expect(factory).toHaveBeenCalledTimes(1)
  })

  it('validates through ~standard exactly as the schema itself does', () => {
    const lazy = lazySchema(build)
    const eager = build()
    for (const input of [{ q: 'x', page: 2 }, { q: 'x', page: 0 }, { q: '' }, {}, { q: 1 }]) {
      expect(lazy['~standard'].validate(input)).toEqual(eager['~standard'].validate(input))
      expect(lazy.safeParse(input)).toEqual(eager.safeParse(input))
    }
  })

  it('throws the schema’s own error from parse', () => {
    expect(() => lazySchema(build).parse({ q: '' })).toThrow(z.ZodError)
  })

  it('looks like a Standard Schema to the router', () => {
    const standard = lazySchema(build)['~standard']
    expect(standard.version).toBe(1)
    expect(standard.vendor).toBe('zod')
    expect(typeof standard.validate).toBe('function')
  })
})

describe('lazySchema with dropUnreadableKeys', () => {
  const lenientSearchSchema = <T extends z.ZodType>(build: () => T) => lazySchema(build, { dropUnreadableKeys: true })
  const build = () => z.object({ year: z.coerce.number().min(2016).max(2026).optional(), cui: z.string().optional(), lang: z.enum(['ro', 'en']).optional() })

  it('drops only the keys it cannot read, keeping the rest', () => {
    const schema = lenientSearchSchema(build)

    expect(schema.parse({ year: 1990, cui: 4267117, lang: 'en' })).toEqual({ lang: 'en' })
    expect(schema.safeParse({ year: 2025, cui: '4267117' })).toMatchObject({ success: true, data: { year: 2025, cui: '4267117' } })
  })

  it('validates through ~standard the same way (what the router calls)', () => {
    const result = lenientSearchSchema(build)['~standard'].validate({ year: 1990, lang: 'ro' })

    expect(result).toEqual({ value: { lang: 'ro' } })
  })

  it('writes a dropped key back as undefined, so a passthrough parent search merged under it cannot bring it back', () => {
    const parsed = lenientSearchSchema(build).parse({ year: 1990, lang: 'en' }) as Record<string, unknown>
    const fromStandard = lenientSearchSchema(build)['~standard'].validate({ year: 1990 }) as { value: Record<string, unknown> }

    expect(Object.prototype.hasOwnProperty.call(parsed, 'year')).toBe(true)
    expect({ ...{ year: 1990, utm: 'x' }, ...parsed }).toEqual({ utm: 'x', lang: 'en' })
    expect(Object.prototype.hasOwnProperty.call(fromStandard.value, 'year')).toBe(true)
  })

  it('still fails when the value is not an object at all', () => {
    expect(lenientSearchSchema(build).safeParse('nope').success).toBe(false)
  })
})

describe('droppedSearchKeys', () => {
  it('names the known keys the validated search lost, ignoring keys the schema does not know', () => {
    const schema = lazySchema(() => z.object({ year: z.coerce.number().min(2016).optional(), lang: z.string().optional() }), { dropUnreadableKeys: true })
    const raw = { year: 1990, lang: 'en', utm_source: 'x' }

    expect(droppedSearchKeys(schema, raw, schema.parse(raw))).toEqual(['year'])
    expect(droppedSearchKeys(schema, { year: 2020 }, schema.parse({ year: 2020 }))).toEqual([])
    expect(droppedSearchKeys(schema, undefined, {})).toEqual([])
  })
})
