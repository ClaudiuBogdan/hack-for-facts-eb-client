import { captions } from '../edition/captions'
import { count, PLACE_GROUPS } from './d01.data'
import { peopleRadius } from './map-style'
import type { DotsModule } from './d01.morph-painter'
import { loadNames } from './map-tooltip'
import { loadDots } from './map-dots'

const top = PLACE_GROUPS.find((group) => group.key === 'top')
if (!top?.units.numerator || !top.units.denominator || !top.residents.numerator || !top.residents.denominator) {
  throw new Error('Missing census counts for the most populous localities')
}

export const HALF = {
  places: top.units.numerator,
  population: top.residents.numerator,
  allPlaces: top.units.denominator,
  allPeople: top.residents.denominator,
  title: captions.d01.title.replace('{count}', count(top.units)),
  sourceIds: top.units.sourceIds,
}

/** The scrubber steps through the original census ranking. Stop at the first
 * locality that brings the running sum to half, including on rounded displays. */
export function rankedPlaces({ DOTS_RESIDENTS: people, DOTS_XY: xy }: DotsModule) {
  if (people.length !== HALF.allPlaces || xy.length !== 2 * HALF.allPlaces) throw new Error('Incomplete census map')
  let sum = 0
  const points = people.map((residents, index) => {
    const x = xy[index * 2]
    const y = xy[index * 2 + 1]
    if (x === undefined || y === undefined || residents > (people[index - 1] ?? Infinity)) throw new Error('Invalid census ranking')
    sum += residents
    return { x, y, residents, rank: index + 1, cumulative: sum, radius: peopleRadius(residents) * 0.81 }
  })
  const last = points[HALF.places - 1]
  if (!last || sum !== HALF.allPeople || last.cumulative !== HALF.population ||
    last.cumulative * 2 < sum || (last.cumulative - last.residents) * 2 >= sum) {
    throw new Error('Census map and half-population threshold disagree')
  }
  return points
}

type Point = ReturnType<typeof rankedPlaces>[number]

// Keep larger circles anchored and place each smaller one in the closest free
// spot on a ring around its census point. Compute once, so scrubbing never
// moves a place that was already on the map. Retain the anchors for inspection.
export function separateCircles(points: readonly Point[]) {
  const placed: (Point & { anchorX: number; anchorY: number })[] = []
  for (const point of points) {
    const { x: anchorX, y: anchorY, radius } = point
    const fits = (x: number, y: number) => placed.every((other) =>
      (other.x - x) ** 2 + (other.y - y) ** 2 >= (other.radius + radius + 8) ** 2,
    )
    let x = anchorX
    let y = anchorY
    if (!fits(x, y)) {
      search: for (let distance = 4; distance <= 400; distance += 4) {
        const steps = Math.ceil(2 * Math.PI * distance / 6)
        for (let i = 0; i < steps; i += 1) {
          const angle = 2 * Math.PI * i / steps
          x = anchorX + distance * Math.cos(angle)
          y = anchorY + distance * Math.sin(angle)
          if (fits(x, y)) break search
        }
      }
      if (!fits(x, y)) throw new Error(`No space for census rank ${point.rank}`)
    }
    placed.push({ ...point, x, y, anchorX, anchorY })
  }
  return placed
}

export async function loadRanking() {
  const [dots, names] = await Promise.all([loadDots(), loadNames()])
  const points = rankedPlaces(dots)
  return {
    names,
    counties: dots.DOTS_COUNTY_BORDERS,
    // One path for the background keeps scrubbing independent of the number of grey dots.
    context: points.slice(HALF.places).map(({ x, y }) => `M${x} ${y}h.1`).join(''),
    cities: separateCircles(points.slice(0, HALF.places)),
  }
}

export type Ranking = Awaited<ReturnType<typeof loadRanking>>
