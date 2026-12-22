import { BILLION, MILLION, clamp, smooth, type Chart, type Band } from '../flow-layout'
import { number } from '../numbers'

type Surface = CanvasRenderingContext2D
const derivative = (t: number) => 30 * t * t * (1 - t) * (1 - t)
export const numeralFont = 'BudgetEngraved'

function context(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas 2D unavailable')
  return ctx
}

function setSize(ctx: Surface, w: number, h: number, ratio: number) {
  ctx.canvas.width = Math.round(w * ratio)
  ctx.canvas.height = Math.round(h * ratio)
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
}
function surface(w: number, h: number, dpr: number) {
  const ctx = context(document.createElement('canvas'))
  setSize(ctx, w, h, dpr)
  return ctx
}
function drawLine(path: Path2D, band: Pick<Band, 'y0' | 'y1'>, top: number, bottom: number, chart: Chart) {
  const { w, x0, x1 } = chart,
    dw = x1 - x0,
    { y0, y1 } = band
  const dy = y1 - y0
  path.moveTo(0, y0 + top)
  path.lineTo(x0, y0 + top)
  // Four piecewise Hermite cubics preserve vertical thickness on steep paths.
  const n = 4
  const shape = (offset: number, dir: number) => {
    for (let j = 0; j < n; j++) {
      const a = dir > 0 ? j / n : 1 - j / n,
        b = a + dir / n
      const p = (dw * (b - a)) / 3
      path.bezierCurveTo(
        x0 + dw * a + p,
        y0 + offset + dy * (smooth(a) + (derivative(a) * (b - a)) / 3),
        x0 + dw * b - p,
        y0 + offset + dy * (smooth(b) - (derivative(b) * (b - a)) / 3),
        x0 + dw * b,
        y0 + offset + dy * smooth(b),
      )
    }
  }
  shape(top, 1)
  path.lineTo(w, y1 + top)
  path.lineTo(w, y1 + bottom)
  path.lineTo(x1, y1 + bottom)
  shape(bottom, -1)
  path.lineTo(0, y0 + bottom)
  path.closePath()
}
function weave(ctx: Surface, chart: Chart, tone: number, filter?: (band: Band) => boolean) {
  ctx.save()
  ctx.globalCompositeOperation = 'source-over'
  const p = chart.pitch
  for (const band of chart.bands) {
    if (filter && !filter(band)) continue
    ctx.fillStyle = band.ink
    const whole = Math.floor(band.size / chart.unit),
      fract = band.size % chart.unit
    const stripe = new Path2D(),
      rim = band.size < chart.unit ? 0 : band.dy > 6 ? 1.38 : 0.64
    // Erase the previous layer only under this piece of the weave.
    if (!filter) {
      drawLine(stripe, band, -rim, band.dy + rim, chart)
      ctx.globalCompositeOperation = 'destination-out'
      ctx.globalAlpha = Math.min(1, band.dy / 0.85)
      ctx.fill(stripe)
    }
    ctx.globalCompositeOperation = 'source-over'
    ctx.globalAlpha = 1
    const inkTone = band.dy < 12 && !filter ? Math.max(0.45, tone) : tone
    if (p * devicePixelRatio < 2.2) {
      const paint = new Path2D()
      drawLine(paint, band, 0, band.dy, chart)
      ctx.globalAlpha = inkTone
      ctx.fill(paint)
      if (whole >= 4) {
        const engraved = new Path2D()
        for (let s = 2; s < whole; s += 4) drawLine(engraved, band, (s + 0.5) * p - 0.32, (s + 0.5) * p + 0.32, chart)
        ctx.globalAlpha = 0.109
        ctx.fill(engraved)
      }
      continue
    }
    // A sparse weave can otherwise obscure the type and the share indicator.
    if (chart.item && !filter && tone < 0.3 && p > 2) ctx.globalAlpha = 0.54
    if (whole) {
      const path = new Path2D()
      for (let t = 0; t < whole; t++) drawLine(path, band, (t + 0.5 - inkTone / 2) * p, (t + 0.5 + inkTone / 2) * p, chart)
      ctx.fill(path)
    }
    if (fract) {
      const y = whole * p,
        portion = (fract / chart.unit) * p
      const path = new Path2D()
      drawLine(path, band, y + portion * (0.5 - inkTone / 2), y + portion * (0.5 + inkTone / 2), chart)
      ctx.fill(path)
    }
  }
  ctx.restore()
}
function figure(chart: Chart) {
  const { scaleTotal: amount, item, phone, h, w, x0, x1 } = chart
  const single = item && chart.right.group.length === 1,
    unit = amount >= BILLION ? BILLION : MILLION
  const gap = item && !single && phone
  const box = gap ? chart.x1 - 34 : w - 32
  const label = number(amount / unit, item ? 2 : 0)
  return {
    label,
    boxW: phone ? (item ? box : w * 0.92) : Math.min(w * (item ? 0.575 : 0.675), x1 - x0 - (item ? 124 : 54)),
    boxH: h * (phone ? 0.43 : item ? 0.63 : 0.755),
    x: phone ? (gap ? chart.x1 / 2 : w / 2) : (x0 + x1) / 2,
    y: h * (phone ? (item ? (single ? 0.39 : 0.49) : 0.366) : item ? 0.388 : 0.435),
  }
}
function numberFit(ctx: Surface, fig: ReturnType<typeof figure>) {
  const size = 600
  ctx.font = '900 ' + size + 'px ' + numeralFont
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
  const m = ctx.measureText(fig.label)
  const ratio = Math.min(
    fig.boxW / (m.actualBoundingBoxLeft + m.actualBoundingBoxRight),
    fig.boxH / (m.actualBoundingBoxAscent + m.actualBoundingBoxDescent),
  )
  ctx.font = '900 ' + ratio * size + 'px ' + numeralFont
  const q = ctx.measureText(fig.label)
  const w = q.actualBoundingBoxLeft + q.actualBoundingBoxRight,
    h = q.actualBoundingBoxAscent + q.actualBoundingBoxDescent
  return {
    left: fig.x - w / 2 + q.actualBoundingBoxLeft,
    base: fig.y - h / 2 + q.actualBoundingBoxAscent,
    x: fig.x,
    y: fig.y,
    w,
    h,
  }
}
function drawFigure(ctx: Surface, fig: ReturnType<typeof figure>) {
  const b = numberFit(ctx, fig)
  ctx.fillStyle = '#000'
  const point = fig.label.includes(',') ? ',' : '.'
  const [whole, rem] = fig.label.split(point)
  if (rem === undefined) {
    ctx.fillText(fig.label, b.left, b.base)
    return b
  }
  const pre = ctx.measureText(whole).width,
    comma = ctx.measureText(point).width
  const x = b.left + 0.2 * comma
  // Keep the baseline of the smaller punctuation at the bottom of the digits.
  const y = fig.y + ctx.measureText(whole).actualBoundingBoxAscent * 0.5
  ctx.fillText(whole, x, y)
  ctx.save()
  ctx.translate(x + pre, y)
  ctx.scale(0.6, 0.6)
  ctx.fillText(point, 0, 0)
  ctx.restore()
  ctx.fillText(rem, x + pre + 0.6 * comma, y)
  return b
}
// Draw a pale layer across the paper and mask a denser second layer with the
// actual rounded total. The amount of each allocation is independent of the mask.
export function paint(art: HTMLCanvasElement, chart: Chart) {
  const { w, h, phone, x0, x1 } = chart
  // Cap the backing stores on large screens and release the temporary canvases promptly.
  const dpr = Math.min(3, Math.sqrt(11_000_000 / (w * h)), 8192 / w)
  const out = surface(w, h, dpr)
  const fig = figure(chart),
    ink = surface(w, h, dpr)
  weave(out, chart, 0.208)
  weave(ink, chart, 0.906)
  ink.globalCompositeOperation = 'destination-in'
  if ('filter' in ink && chart.pitch * devicePixelRatio >= 2.2) ink.filter = 'blur(' + 0.38 * dpr + 'px)'
  // Apply the entire numeral as one mask. Repeated destination-in calls
  // would intersect the digits on either side of the comma.
  let metric
  if (chart.item) {
    const mask = surface(w, h, dpr)
    metric = drawFigure(mask, fig)
    ink.drawImage(mask.canvas, 0, 0, w, h)
    mask.canvas.width = mask.canvas.height = 1
  } else metric = drawFigure(ink, fig)
  out.save()
  out.globalCompositeOperation = 'source-over'
  out.drawImage(ink.canvas, 0, 0, w, h)
  out.restore()
  ink.canvas.width = ink.canvas.height = 1
  const fade = out.createLinearGradient(0, 0, w, 0)
  const edge = (x: number, a: number) => fade.addColorStop(x, 'rgba(0,0,0,' + a + ')')
  const gutter = x0 / w
  const span = chart.item
    ? Math.max(1, Math.min(120, metric.x - metric.w / 2 - x0 - 16, x1 - metric.x - metric.w / 2 - 16)) / w
    : 0.034
  edge(0, 0.41)
  edge(gutter, 0.41)
  edge(gutter + span, 1)
  edge(x1 / w - span, 1)
  edge(x1 / w, 0.41)
  edge(1, 0.41)
  if (phone) {
    const pale = out.createLinearGradient(0, 0, w, 0)
    pale.addColorStop(0, 'rgba(0,0,0,.24)')
    pale.addColorStop(0.4, 'rgba(0,0,0,.36)')
    pale.addColorStop(0.64, 'black')
    pale.addColorStop(1, 'black')
    if (chart.item) {
      const headerFade = out.createLinearGradient(0, 0, 0, Math.min(96, h * 0.22))
      headerFade.addColorStop(0, 'rgba(0,0,0,.2)')
      headerFade.addColorStop(0.51, 'rgba(0,0,0,.33)')
      headerFade.addColorStop(1, 'black')
      out.save()
      out.globalCompositeOperation = 'destination-in'
      out.fillStyle = headerFade
      out.fillRect(0, 0, w, h)
      out.restore()
      if (chart.right.group.length === 1) {
        const endCap = out.createLinearGradient(0, h * 0.66, 0, h * 0.87)
        endCap.addColorStop(0, 'black')
        endCap.addColorStop(1, 'rgba(0,0,0,.26)')
        out.save()
        out.globalCompositeOperation = 'destination-in'
        out.fillStyle = endCap
        out.fillRect(0, 0, w, h)
        out.restore()
      } else {
        const fadeR = out.createLinearGradient(0, 0, w, 0)
        fadeR.addColorStop(0, 'black')
        fadeR.addColorStop(x1 / w - 15 / w, 'black')
        fadeR.addColorStop(x1 / w + 0.02, 'rgba(0,0,0,.28)')
        out.save()
        out.globalCompositeOperation = 'destination-in'
        out.fillStyle = fadeR
        out.fillRect(0, 0, w, h)
        out.restore()
      }
    } else {
      out.save()
      out.beginPath()
      out.rect(0, 0, w, h * 0.146)
      out.rect(0, h * 0.564, w, h * 0.436)
      out.clip()
      out.globalCompositeOperation = 'destination-in'
      out.fillStyle = pale
      out.fillRect(0, 0, w, h)
      out.restore()
    }
  } else {
    out.save()
    out.globalCompositeOperation = 'destination-in'
    out.fillStyle = fade
    out.fillRect(0, 0, w, h)
    out.restore()
  }
  const page = context(art)
  setSize(page, w, h, Math.min(dpr, window.devicePixelRatio || 1))
  page.imageSmoothingEnabled = true
  page.imageSmoothingQuality = 'high'
  page.drawImage(out.canvas, 0, 0, w, h)
  out.canvas.width = out.canvas.height = 1
  return { x: metric.x, y: metric.y + metric.h / 2 + clamp(chart.h * 0.028, 10, 19) }
}

// Paint once per selection. The browser blends the two fixed layers, without
// copying the full high-DPI canvas on every animation frame.
export function paintSelection(canvas: HTMLCanvasElement, chart: Chart, selected: readonly Band[]) {
  const path = context(canvas)
  const { w, h, x0, x1 } = chart
  const ratio = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(5_000_000 / (w * h)))
  // Reuse the full-resolution layer when moving between strands.
  if (canvas.width === Math.round(w * ratio) && canvas.height === Math.round(h * ratio)) {
    path.clearRect(0, 0, w, h)
  } else {
    setSize(path, w, h, ratio)
  }
  const match = (band: Band) => selected.includes(band)
  const connected = new Set(
    [...chart.left.group, ...chart.right.group].filter((row) => row.parts.some(match)).flatMap((row) => row.parts),
  )
  weave(path, chart, 0.2, (band) => !match(band) && connected.has(band))
  path.save()
  path.fillStyle = '#eeeef0'
  for (const band of selected) {
    const strip = new Path2D()
    drawLine(strip, band, -0.3, band.dy + 0.3, chart)
    path.fill(strip)
  }
  path.restore()
  weave(path, chart, 0.8, match)
  const fade = path.createLinearGradient(0, 0, w, 0)
  fade.addColorStop(0, 'rgba(0,0,0,.12)')
  fade.addColorStop(x0 / w, 'rgba(0,0,0,.19)')
  fade.addColorStop(x0 / w + 0.032, 'black')
  fade.addColorStop(x1 / w - 0.032, 'black')
  fade.addColorStop(x1 / w, 'rgba(0,0,0,.19)')
  fade.addColorStop(1, 'rgba(0,0,0,.12)')
  path.save()
  path.globalCompositeOperation = 'destination-in'
  path.fillStyle = fade
  path.fillRect(0, 0, w, h)
  path.restore()
}

export function moveBands(canvas: HTMLCanvasElement, prev: Chart, next: Chart) {
  const s = context(canvas)
  const fromMap = new Map(prev.bands.map((b) => [b.pair, b]))
  const joins = next.bands.flatMap((b) => {
    const a = fromMap.get(b.pair)
    return a ? [{ a, b }] : []
  })
  if (!joins.length) return
  const holder = canvas.parentElement!
  const stop = () => {
    cancelAnimationFrame(frame)
    holder.style.removeProperty('--reveal')
    canvas.style.removeProperty('opacity')
    canvas.width = canvas.height = 1
  }
  setSize(s, next.w, next.h, Math.min(1.7, devicePixelRatio))
  const begin = performance.now()
  const mix = (a: number, b: number, t: number) => a + (b - a) * t
  let frame = 0
  function step(now: number) {
    const u = clamp((now - begin) / 680, 0, 1)
    if (u >= 1) {
      stop()
      return
    }
    const t = smooth(clamp(u / 0.8, 0, 1))
    s.clearRect(0, 0, next.w, next.h)
    for (const { a, b } of joins) {
      const from = (a.y0 / prev.h) * next.h,
        to = (a.y1 / prev.h) * next.h
      const band = {
        y0: mix(from, b.y0, t),
        y1: mix(to, b.y1, t),
        dy: mix((a.dy * next.h) / prev.h, b.dy, t),
      }
      const splitCount = Math.max(1, Math.min(550, Math.round(band.dy / (1.8 - 0.8 * t))))
      const p0 = band.dy / splitCount
      const path = new Path2D()
      for (let i = 0; i < splitCount; i++) drawLine(path, band, (i + 0.14) * p0, (i + 0.86) * p0, next)
      s.fillStyle = b.ink
      s.fill(path)
    }
    const fade = smooth(clamp((u - 0.61) / 0.39, 0, 1))

    canvas.style.opacity = String(0.7 - 0.64 * fade)
    holder.style.setProperty('--reveal', String(fade))
    frame = requestAnimationFrame(step)
  }
  step(begin)
  return stop
}
