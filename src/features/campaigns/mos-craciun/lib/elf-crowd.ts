/**
 * Every elf on the payroll, one figure each, on one canvas.
 *
 * They stand in rows that reach far back, arrive row by row, and jump as a
 * wave goes through them. The canvas is drawn only while someone moves: at
 * rest it is a still picture and costs nothing.
 */

type Place = { readonly x: number; readonly y: number; readonly size: number; readonly art: number; readonly row: number }
type Wave = { readonly x: number; readonly y: number; readonly at: number }

/** The sheet: four elves side by side, each as wide and tall as this many of its own units, standing `FOOT` from its left. */
const KINDS = 4
const RATIO = 98 / 68
const FOOT = 32 / 68
/** How much wider a figure is than the room it stands in: a crowd overlaps. */
const WIDE = 1.62
/** Room over the last row for hats and jumps, and under the first for boots. */
const ABOVE = 34
const BELOW = 6

const ROW_SECONDS = 1.35
const POP_SECONDS = 0.42
const WAVE_SPEED = 640
const JUMP_SECONDS = 0.46

const chance = (n: number) => {
  const v = Math.sin(n * 12.9898) * 43758.5453
  return v - Math.floor(v)
}

/** Where each of them stands, those at the back smaller and closer together. Exactly `count` places. */
export function crowdPlaces(count: number, width: number, height: number): readonly Place[] {
  if (width <= 0 || height <= 0) return []
  /** How many times larger the front row is than the last. */
  const near = Math.min(5, 2.6 + width / 420)
  const lay = (cell: number) => {
    const rows: { readonly y: number; readonly cell: number; readonly people: number }[] = []
    let y = cell * 1.2
    while (y < height) {
      const size = cell * (1 + (near - 1) * (y / height) ** 1.25)
      rows.push({ y, cell: size, people: Math.max(1, Math.floor(width / size)) })
      y += size * 0.62
    }
    return rows
  }
  const holds = (cell: number) => lay(cell).reduce((sum, row) => sum + row.people, 0)
  let low = 0.5
  let high = 80
  for (let i = 0; i < 32; i += 1) {
    const cell = (low + high) / 2
    if (holds(cell) >= count) low = cell
    else high = cell
  }
  const rows = lay(low)
  const extra = rows.reduce((sum, row) => sum + row.people, 0) - count
  // Whoever is too many is left out one to a row, from the front.
  const people = rows.map((row, i) => row.people - (Math.floor(extra / rows.length) + (rows.length - 1 - i < extra % rows.length ? 1 : 0)))
  return rows.flatMap((row, r) => {
    const step = width / people[r]
    return Array.from({ length: people[r] }, (_, i): Place => {
      const n = r * 211 + i
      return {
        x: (i + 0.12 + 0.76 * chance(r * 7.7 + 0.31) + 0.3 * (chance(n) - 0.5)) * step,
        y: row.y + row.cell * 0.16 * (chance(n + 0.4) - 0.5),
        size: row.cell * (0.94 + 0.12 * chance(n + 0.7)),
        art: Math.floor(chance(n + 0.2) * KINDS),
        row: r,
      }
    })
  })
}

const settle = (k: number) => (k >= 1 ? 1 : 1 - Math.exp(-6 * k) * Math.cos(9 * k))

export type ElfCrowd = {
  /** Lay them out for the canvas's present size. */
  readonly fit: () => void
  /** They arrive, and greet. Without motion they are simply there. */
  readonly arrive: (moving: boolean) => void
  /** A wave from this point of the canvas, in its own pixels; from the left edge when no point is given. */
  readonly wave: (x?: number, y?: number) => void
  readonly stop: () => void
}

export function createElfCrowd(canvas: HTMLCanvasElement, sheet: HTMLImageElement, count: number): ElfCrowd {
  const c = canvas.getContext('2d')
  const small = new Map<string, HTMLCanvasElement>()
  let places: readonly Place[] = []
  let width = 0
  let height = 0
  let ratio = 1
  let frame = 0
  let began = Number.NEGATIVE_INFINITY
  let here = false
  let waves: readonly Wave[] = []

  /** An elf at about the size it is drawn, made once per size: shrinking 2,400 pictures every frame is slow and rough. */
  const sized = (art: number, wide: number) => {
    const w = Math.max(2, Math.round(wide * ratio))
    const key = `${art}/${w}`
    const made = small.get(key)
    if (made) return made
    const paper = document.createElement('canvas')
    paper.width = w
    paper.height = Math.round(w * RATIO)
    const p = paper.getContext('2d')
    if (p) {
      p.imageSmoothingQuality = 'high'
      const cell = sheet.naturalWidth / KINDS
      p.drawImage(sheet, art * cell, 0, cell, sheet.naturalHeight, 0, 0, paper.width, paper.height)
    }
    small.set(key, paper)
    return paper
  }

  const draw = (now: number) => {
    if (!c) return false
    const s = (now - began) / 1000
    const rows = places.length > 0 ? places[places.length - 1].row + 1 : 1
    let busy = s < ROW_SECONDS + 1 + POP_SECONDS
    c.setTransform(ratio, 0, 0, ratio, 0, 0)
    c.clearRect(0, 0, width, height)
    for (const elf of places) {
      const born = ROW_SECONDS * (elf.row / rows) + 0.5 * Math.abs(elf.x / width - 0.5)
      if (s < born) continue
      const grown = settle((s - born) / POP_SECONDS)
      let jump = 0
      for (const wave of waves) {
        const since = (now - wave.at) / 1000 - Math.hypot(elf.x - wave.x, (elf.y - wave.y) * 1.7) / WAVE_SPEED
        if (since > 0 && since < JUMP_SECONDS) jump = Math.max(jump, Math.sin((since / JUMP_SECONDS) * Math.PI))
      }
      const wide = elf.size * WIDE
      const high = wide * RATIO * grown
      // Those far back are paled by the air.
      c.globalAlpha = Math.min(1, 0.6 + 0.4 * Math.min(1, (elf.row / rows) * 2.2))
      c.drawImage(sized(elf.art, wide), elf.x - wide * FOOT, ABOVE + elf.y - elf.size * 0.62 * jump - high, wide, high)
    }
    c.globalAlpha = 1
    const reach = (Math.hypot(width, height * 1.7) / WAVE_SPEED + JUMP_SECONDS) * 1000
    waves = waves.filter((wave) => now - wave.at < reach)
    busy ||= waves.length > 0
    return busy
  }

  const run = () => {
    if (frame === 0) frame = requestAnimationFrame(tick)
  }
  function tick(now: number) {
    frame = 0
    if (draw(now)) run()
  }

  return {
    fit: () => {
      const box = { width: canvas.clientWidth, height: canvas.clientHeight }
      const sharp = Math.min(2, window.devicePixelRatio || 1)
      if (box.width === width && box.height === height && sharp === ratio) return
      ;({ width, height } = box)
      ratio = sharp
      canvas.width = Math.round(width * ratio)
      canvas.height = Math.round(height * ratio)
      small.clear()
      places = crowdPlaces(count, width, height - ABOVE - BELOW)
      if (here) run()
    },
    arrive: (moving) => {
      here = true
      const now = performance.now()
      began = moving ? now : Number.NEGATIVE_INFINITY
      // Once the last row stands, a first wave runs through them.
      if (moving) waves = [{ x: 0, y: height / 2, at: now + 2300 }]
      run()
    },
    wave: (x = 0, y = height / 2) => {
      if (!here) return
      waves = [...waves.slice(-3), { x, y: y - ABOVE, at: performance.now() }]
      run()
    },
    stop: () => {
      cancelAnimationFrame(frame)
      frame = 0
      small.clear()
    },
  }
}
