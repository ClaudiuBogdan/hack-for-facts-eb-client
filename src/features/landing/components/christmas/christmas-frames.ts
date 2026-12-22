import motion from './scarf-motion.json'

/**
 * Draws what moves in the Christmas header beyond CSS: the falling snow and the
 * two ends of the scarf. One loop for both, at most sixty times a second, and
 * only for what is on screen.
 *
 * It knows nothing of the page. Everything it needs is told to it in messages,
 * so the same code runs in a worker (`christmas-motion.worker.ts`) or, where
 * a worker cannot draw, on the page (`christmas-motion.ts`).
 */

export type Surface = HTMLCanvasElement | OffscreenCanvas
export type Size = { readonly width: number; readonly height: number; readonly ratio: number }

export type MotionMessage =
  | { readonly type: 'snow'; readonly canvas: Surface; readonly crystals: ImageBitmap; readonly dark: boolean; readonly size: Size }
  | { readonly type: 'scarf'; readonly canvas: Surface; readonly pieces: readonly ImageBitmap[]; readonly size: Size }
  | { readonly type: 'theme'; readonly dark: boolean }
  | { readonly type: 'size'; readonly of: 'snow' | 'scarf'; readonly size: Size }
  | { readonly type: 'seen'; readonly of: 'snow' | 'scarf'; readonly seen: boolean }
  | { readonly type: 'stop' }

/** Whether the scarf's canvas shows what the pictures under it do, or has stopped to. */
export type MotionAnswer = 'scarf-moving' | 'scarf-lost'

type Brush = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D
const brushOf = (canvas: Surface) => (canvas as OffscreenCanvas).getContext('2d') as Brush | null

const TAU = Math.PI * 2
const mix = (a: number, b: number, k: number) => a + (b - a) * k
const clamp = (v: number, low: number, high: number) => Math.min(high, Math.max(low, v))

function seeded(seed: number): () => number {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let v = Math.imul(a ^ (a >>> 15), 1 | a)
    v = (v + Math.imul(v ^ (v >>> 7), 61 | v)) ^ v
    return ((v ^ (v >>> 14)) >>> 0) / 4294967296
  }
}

// ─────────────────────────────────────────────────────────── the snow ──

const KINDS = 6
/** A crystal fills this much of its square in the picture. */
const FILL = 0.88

/**
 * From the farthest to the nearest: soft clumps, then single crystals. `count`
 * is for a hero of 1280 × 720. `loose` is how much a flake is at the wind's mercy.
 */
const LAYERS = [
  { crystal: false, count: 120, size: [1.5, 2.8], speed: [24, 34], loose: 0.36, alpha: 0.85 },
  { crystal: false, count: 64, size: [3, 5.4], speed: [38, 56], loose: 0.65, alpha: 0.95 },
  { crystal: true, count: 34, size: [11, 18], speed: [38, 54], loose: 0.8, alpha: 0.95 },
  { crystal: true, count: 13, size: [20, 32], speed: [56, 78], loose: 1.1, alpha: 1 },
] as const

type Flake = { readonly crystal: boolean; readonly loose: number; readonly kind: number; readonly x: number; readonly y: number; readonly size: number; readonly speed: number; readonly alpha: number; readonly pace: number; readonly phase: number; readonly rock: number; readonly spin: number }

function scatter(area: number): readonly Flake[] {
  const next = seeded(24)
  return LAYERS.flatMap((layer) =>
    Array.from({ length: Math.max(3, Math.round(layer.count * area)) }, (): Flake => {
      const large = next() ** 1.5
      return {
        crystal: layer.crystal, loose: layer.loose, kind: Math.floor(next() * KINDS), x: next(), y: next(),
        size: mix(layer.size[0], layer.size[1], large), speed: mix(layer.speed[0], layer.speed[1], 0.7 * large + 0.3 * next()), alpha: layer.alpha * (0.78 + 0.22 * next()),
        // A large crystal rocks slowly, a small one quickly.
        pace: mix(2.2, 1.1, large) * (0.8 + 0.4 * next()) * (next() < 0.5 ? -1 : 1), phase: next() * TAU, rock: 0.5 + 0.6 * next(), spin: (next() - 0.5) * 0.7,
      }
    }),
  )
}

/** White snow does not show on a white page: by day it is the blue of ice in shade. */
const inkOf = (dark: boolean) => (dark ? '248 251 255' : '158 187 224')

/** Somewhere to draw that is never shown, on the page or in a worker. */
function sheetOf(width: number, height: number): Surface {
  if (typeof document === 'undefined') return new OffscreenCanvas(width, height)
  return Object.assign(document.createElement('canvas'), { width, height })
}

function clumpOf(dark: boolean): Surface {
  const canvas = sheetOf(32, 32)
  const c = brushOf(canvas)
  if (c) {
    const ink = inkOf(dark)
    const g = c.createRadialGradient(16, 16, 0, 16, 16, 16)
    g.addColorStop(0, `rgb(${ink})`)
    g.addColorStop(0.42, `rgb(${ink} / 0.95)`)
    g.addColorStop(0.7, `rgb(${ink} / 0.5)`)
    g.addColorStop(1, `rgb(${ink} / 0)`)
    c.fillStyle = g
    c.fillRect(0, 0, 32, 32)
  }
  return canvas
}

/** The picture's own crystals, with their light and shade, tinted for the page they fall over. */
function crystalsOf(picture: ImageBitmap, dark: boolean): Surface {
  const canvas = sheetOf(picture.width, picture.height)
  const c = brushOf(canvas)
  if (c) {
    c.drawImage(picture, 0, 0)
    c.globalCompositeOperation = 'multiply'
    c.fillStyle = `rgb(${inkOf(dark)})`
    c.fillRect(0, 0, canvas.width, canvas.height)
    // Multiplying paints the empty ground as well; keep only where the picture is.
    c.globalCompositeOperation = 'destination-in'
    c.drawImage(picture, 0, 0)
  }
  return canvas
}

function createSnow(canvas: Surface, picture: ImageBitmap) {
  const c = brushOf(canvas)
  if (!c) return undefined
  let clump: Surface | undefined
  let crystals: Surface | undefined
  let width = 0
  let height = 0
  let ratio = 1
  let flakes: readonly Flake[] = []

  const tint = (dark: boolean) => {
    clump = clumpOf(dark)
    crystals = crystalsOf(picture, dark)
  }
  const fit = (size: Size) => {
    width = size.width
    height = size.height
    // Flakes are soft: past one and a half, more pixels cost fill and show nothing.
    ratio = Math.min(size.ratio, 1.5)
    canvas.width = Math.round(width * ratio)
    canvas.height = Math.round(height * ratio)
    // A small screen gets more than its share, or it would hardly be snowing.
    flakes = scatter(0.85 * ((width * height) / (1280 * 720)) ** 0.75)
  }

  /**
   * A flat crystal falls as a leaf does. It rocks: in the middle of the swing
   * the air holds it up and it slides across, at either end it stands a little
   * on its edge and slips down. Eddies carry neighbours along together. All of
   * it is a function of the time, so a dropped frame loses nothing.
   */
  const draw = (t: number) => {
    if (!clump || !crystals) return
    c.setTransform(1, 0, 0, 1, 0, 0)
    c.clearRect(0, 0, canvas.width, canvas.height)
    const wind = 17 * t + 9 * Math.sin(t * 0.52) + 5 * Math.sin(t * 1.21 + 1.1)
    for (const f of flakes) {
      const room = f.size + 24
      const down = height + 2 * room
      const over = width + 2 * room
      const beat = f.phase + f.pace * t
      const slip = f.crystal ? (0.15 * f.speed * Math.sin(2 * beat)) / f.pace : 0
      const y = ((f.y * down + (f.speed + 10) * t - slip) % down) - room
      const slide = f.crystal ? (0.8 * f.rock * f.speed * Math.cos(beat)) / Math.abs(f.pace) : 3 * f.loose * Math.sin(beat)
      const eddy = f.loose * (13 * Math.sin(y / 170 + t * 0.55 + f.x * 2.2) + 6 * Math.sin(y / 74 - t * 0.9 + f.x * 5))
      const raw = f.x * over + f.loose * wind + slide + eddy
      const x = (((raw % over) + over) % over) - room
      c.globalAlpha = f.alpha
      if (!f.crystal) {
        c.setTransform(ratio, 0, 0, ratio, 0, 0)
        c.drawImage(clump, x - f.size * 0.72, y - f.size * 0.72, f.size * 1.44, f.size * 1.44)
        continue
      }
      const cell = crystals.width / KINDS
      const full = f.size / FILL
      const on = f.phase + f.spin * t + 0.22 * Math.sin(beat + 0.6)
      const flat = Math.cos(f.rock * Math.sin(beat))
      const cos = Math.cos(on)
      const sin = Math.sin(on)
      c.setTransform(ratio * cos, ratio * sin, -ratio * sin * flat, ratio * cos * flat, ratio * x, ratio * y)
      c.drawImage(crystals, f.kind * cell, 0, cell, cell, -full / 2, -full / 2, full, full)
    }
  }
  return { draw, fit, tint }
}

// ────────────────────────────────────────────────────────── the scarf ──

/** The moving part of the picture, in the window's pixels (`christmas-scarf.tsx` lays the canvas out by the same box). */
const [LEFT, TOP, RIGHT, BOTTOM] = [185, 30, 437, 459]
const ROWS = 44
const WAVES = 6
const TERMS = 1 + 2 * WAVES

/**
 * The cloth's movement as it was simulated, row by row down each end: how far
 * the row goes sideways and down, and how much narrower it looks as it turns,
 * each a constant and six harmonics of a six-second loop. The simulation itself
 * was four megabytes of film; this is what is left of it, within a pixel or so.
 */
type Row = readonly [y: number, x: number, dx: readonly number[], dy: readonly number[], dw: readonly number[]]
const ENDS = motion.ends as unknown as readonly (readonly Row[])[]

/** The end's movement at each row of the mesh, between the rows it is known at. */
function meshOf(end: readonly Row[]) {
  const last = end[end.length - 1]
  const before = end[end.length - 2]
  return Array.from({ length: ROWS }, (_, i) => {
    const y = mix(TOP, BOTTOM, i / (ROWS - 1))
    if (y <= end[0][0]) return { y, x: end[0][1], waves: undefined }
    const at = Math.max(1, end.findIndex((row) => row[0] >= y))
    const [a, b] = y >= last[0] ? [before, last] : [end[at - 1], end[at]]
    // Past the hem hangs the fringe, which goes on in the hem's direction, though not as far.
    const k = y >= last[0] ? 1 + (0.7 * (y - last[0])) / (last[0] - before[0]) : (y - a[0]) / (b[0] - a[0])
    const wave = (which: 2 | 3 | 4, amount: number) => a[which].map((v, j) => mix(v, b[which][j], amount))
    return { y, x: mix(a[1], b[1], Math.min(1, k)), waves: [wave(2, k), wave(3, Math.min(1, k)), wave(4, Math.min(1, k))] as const }
  })
}

const VERTEX = `
attribute vec2 at; attribute vec2 uv; attribute float shade; varying vec2 v; varying float s;
void main() { gl_Position = vec4(at.x * 2.0 - 1.0, 1.0 - at.y * 2.0, 0.0, 1.0); v = uv; s = shade; }`
const FRAGMENT = `
precision mediump float; uniform sampler2D art; varying vec2 v; varying float s;
void main() { vec4 c = texture2D(art, v); gl_FragColor = vec4(c.rgb * s, c.a); }`

function createScarf(canvas: Surface, pieces: readonly ImageBitmap[]) {
  const gl = (canvas as OffscreenCanvas).getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: 'low-power' })
  const program = gl?.createProgram()
  if (!gl || !program) return undefined
  for (const [kind, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
    const shader = gl.createShader(kind)
    if (!shader) return undefined
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return undefined
  gl.useProgram(program)
  gl.enable(gl.BLEND)
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
  const textures = pieces.map((piece) => {
    const texture = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, texture)
    for (const [name, value] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, name, value)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, piece)
    return texture
  })
  // The shadow goes with the front end, which throws most of it.
  const [front, back] = ENDS.map(meshOf)
  const meshes = [front, back, front]
  const STRIDE = 5
  const vertices = new Float32Array(ROWS * 2 * STRIDE)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, vertices.byteLength, gl.DYNAMIC_DRAW)
  for (const [name, size, from] of [['at', 2, 0], ['uv', 2, 2], ['shade', 1, 4]] as const) {
    const where = gl.getAttribLocation(program, name)
    gl.enableVertexAttribArray(where)
    gl.vertexAttribPointer(where, size, gl.FLOAT, false, STRIDE * 4, from * 4)
  }
  const basis = new Float32Array(TERMS)
  const sum = (wave: readonly number[]) => wave.reduce((total, v, j) => total + v * basis[j], 0)

  /** `t` in seconds, `amount` from the still pictures (0) to the full wind (1). */
  const draw = (t: number, amount: number) => {
    if (!canvas.width || !canvas.height) return
    gl.viewport(0, 0, canvas.width, canvas.height)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT)
    basis[0] = 1
    for (let k = 1; k <= WAVES; k += 1) {
      basis[2 * k - 1] = Math.cos((TAU * k * t) / motion.seconds)
      basis[2 * k] = Math.sin((TAU * k * t) / motion.seconds)
    }
    meshes.forEach((mesh, layer) => {
      let above = 0
      mesh.forEach(({ y, x, waves }, i) => {
        const dx = waves ? sum(waves[0]) * amount : 0
        const dy = waves ? sum(waves[1]) * amount : 0
        const wide = waves ? 1 + sum(waves[2]) * amount : 1
        // Where the cloth leans away from the light it is a little darker.
        const shade = layer === 0 ? 1 : clamp(1 + 0.55 * (dx - above), 0.86, 1.06)
        above = dx
        for (const [side, edge] of [[0, LEFT], [1, RIGHT]] as const) {
          const o = (i * 2 + side) * STRIDE
          vertices[o] = (x + dx + (edge - x) * wide - LEFT) / (RIGHT - LEFT)
          vertices[o + 1] = (y + dy - TOP) / (BOTTOM - TOP)
          vertices[o + 2] = side
          vertices[o + 3] = (y - TOP) / (BOTTOM - TOP)
          vertices[o + 4] = shade
        }
      })
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, vertices)
      gl.bindTexture(gl.TEXTURE_2D, textures[layer])
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, ROWS * 2)
    })
  }
  const fit = (size: Size) => {
    const ratio = Math.min(size.ratio, 2)
    canvas.width = Math.round(size.width * ratio)
    canvas.height = Math.round(size.height * ratio)
  }
  return { draw, fit, stop: () => gl.getExtension('WEBGL_lose_context')?.loseContext() }
}

// ─────────────────────────────────────────────────────────── the loop ──

/** The simulation's moment the pictures were taken at, so the cloth starts from where it hangs. */
const TAKEN_AT = 118 / 30
const FRAME_MS = 1000 / 60
/** Seconds the wind takes to reach the scarf. */
const RISE = 1.6

/** Gives back what to tell it things with. */
export function createMotion(answer: (what: MotionAnswer) => void): (message: MotionMessage) => void {
  const seen = { snow: false, scarf: false }
  let snow: ReturnType<typeof createSnow>
  let scarf: ReturnType<typeof createScarf>
  let frame = 0
  let drawn = 0
  /** Seconds of motion so far: time off screen does not count, so nothing jumps on the way back. */
  let snowAge = 60
  let scarfAge = 0

  const loop = (now: number) => {
    frame = requestAnimationFrame(loop)
    const since = now - drawn
    // A faster screen gets every other frame; a little early is on time.
    if (since < FRAME_MS - 3) return
    drawn = now
    const step = Math.min(since, 100) / 1000
    if (snow && seen.snow) {
      snowAge += step
      snow.draw(snowAge)
    }
    if (scarf && seen.scarf) {
      scarf.draw(TAKEN_AT + scarfAge, Math.min(1, scarfAge / RISE) ** 2)
      if (scarfAge === 0) answer('scarf-moving')
      scarfAge += step
    }
  }
  const pace = () => {
    const wanted = (snow && seen.snow) || (scarf && seen.scarf)
    if (wanted && !frame) {
      drawn = performance.now()
      frame = requestAnimationFrame(loop)
    } else if (!wanted && frame) {
      cancelAnimationFrame(frame)
      frame = 0
    }
  }

  return (message) => {
    switch (message.type) {
      case 'snow':
        snow = createSnow(message.canvas, message.crystals)
        snow?.tint(message.dark)
        snow?.fit(message.size)
        break
      case 'scarf':
        scarf = createScarf(message.canvas, message.pieces)
        scarf?.fit(message.size)
        // A lost context shows nothing; the pictures under it do.
        message.canvas.addEventListener('webglcontextlost', () => {
          scarf = undefined
          answer('scarf-lost')
          pace()
        })
        break
      case 'theme':
        snow?.tint(message.dark)
        break
      case 'size':
        if (message.of === 'snow') snow?.fit(message.size)
        else scarf?.fit(message.size)
        break
      case 'seen':
        seen[message.of] = message.seen
        break
      case 'stop':
        seen.snow = seen.scarf = false
        scarf?.stop()
        break
    }
    pace()
  }
}
