import { norm } from '../normalize'
import places from '../places.json'

type Unit = (typeof places)[number]
const units = new Map(places.map((x) => [x.id, x]))
const byCounty = new Map<string, Unit[]>()
for (const place of places) {
  const rows = byCounty.get(place.county)
  if (rows) rows.push(place)
  else byCounty.set(place.county, [place])
}
const counties = Array.from(byCounty.keys()).sort((a, b) => a.localeCompare(b, 'ro'))
const find = (id: string) => units.get(id)!
const members = (id: string) => places.filter((x) => x.metro.includes(id))
export const count = (n: number) => n.toLocaleString('ro-RO')
export const delta = (a: number, b: number) => (b / a - 1) * 100
export const change = (v: number) =>
  v.toLocaleString('ro-RO', { signDisplay: 'exceptZero', maximumFractionDigits: 1, minimumFractionDigits: 1 }) + '%'
function sum(rows: Unit[]) {
  return rows.reduce(
    (a, x) => ({
      p11: a.p11 + x.p11,
      p21: a.p21 + x.p21,
      d21: a.d21 + x.d21,
      d26: a.d26 + x.d26,
      work: a.work + x.work,
      homes: a.homes + x.homes,
    }),
    { p11: 0, p21: 0, d21: 0, d26: 0, work: 0, homes: 0 },
  )
}
const geoId = (name: string) => 'judet-' + norm(name)
const totals = Object.fromEntries(counties.map((c) => [geoId(c), sum(byCounty.get(c)!)]))

const national = sum(places)
const index = [
  ...counties.map((c) => ({ name: c, county: '', kind: c === 'București' ? 'Capitală' : 'Județ', id: geoId(c) })),
  ...places.map((u) => ({ name: u.name, kind: u.kind, county: u.id === '179132' ? '' : u.county, id: u.id })),
]

export function territory(id: string) {
  const choice = units.get(id)
  const county = counties.find((c) => geoId(c) === id)
  const centre = id.startsWith('zona-') ? units.get(id.slice(5)) : undefined
  const metro = centre?.metro.includes(centre.id) ? centre : undefined
  const country = !choice && !county && !metro
  const nearby = choice?.near.map(find)
  const rows = choice ? [choice] : county ? byCounty.get(county)! : metro ? members(metro.id) : places
  const data = choice ?? (county ? totals[geoId(county)] : metro ? sum(rows) : national)
  const name =
    choice?.name ??
    (county ? (county === 'București' ? county : 'Județul ' + county) : metro ? 'Teritoriul metropolitan ' + metro.name : 'România')
  const items = country ? counties.map((c) => ({ ...totals[geoId(c)], name: c })) : choice ? (nearby ?? []) : rows
  return { choice, county, metro, country, nearby, rows, data, name, items }
}
export type Territory = ReturnType<typeof territory>
export { find, totals, index, places }

export function randomPlace(current: string) {
  const pool = Math.random() < 0.4 ? index.slice(0, index.length - places.length) : places
  const next = pool[Math.floor(Math.random() * pool.length)].id
  return next === current ? 'romania' : next
}
