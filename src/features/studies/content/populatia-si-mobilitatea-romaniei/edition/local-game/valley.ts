// A 256 × 192 postcard. All coordinates are pixels on the original grid.
// Scenery is painted once per time of day. Only the small sprites move.
export const WIDTH = 256
export const HEIGHT = 192
type Surface = CanvasRenderingContext2D

export function brush(ctx: Surface) {
  function box(color: string, x: number, y: number, w = 1, h = 1) {
    ctx.fillStyle = color
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h))
  }
  function oval(color: string, x: number, y: number, rx: number, ry: number) {
    for (let i = -ry; i <= ry; i++) {
      const dx = Math.round(rx * Math.sqrt(1 - (i * i) / (ry * ry)))
      box(color, x - dx, y + i, dx * 2 + 1)
    }
  }
  return { box, oval }
}

const skies = [
  ['#51bbfc', '#c3f5ff', '#86bfe8', '#528fd1', '#326ba7'],
  ['#60cceb', '#fff8c0', '#8fc8cb', '#598eb0', '#366994'],
  ['#939afa', '#ffdf9a', '#da98ac', '#9576b0', '#585a9f'],
  ['#6748b1', '#ff9677', '#ba6b95', '#7d5797', '#42437f'],
  ['#192759', '#896bcc', '#6454ac', '#3f4188', '#293770'],
]

export function landscape(ctx: Surface, phase: number) {
  const { box, oval } = brush(ctx)
  let seed = 341
  function random(n: number) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return Math.floor((seed / 4294967296) * n)
  }
  const [zenith, horizon, far, middle, close] = skies[phase]
  const sky = ctx.createLinearGradient(0, 0, 0, 100)
  sky.addColorStop(0, zenith)
  sky.addColorStop(1, horizon)
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, WIDTH, HEIGHT)
  const night = phase === 4
  if (night) for (let i = 0; i < 80; i++) box('#fffad9', random(WIDTH), random(72))
  const sunY = [34, 41, 52, 61, 35][phase]
  oval('#fff9be44', 185, sunY, 24, 24)
  oval('#fff9be66', 185, sunY, 19, 19)
  oval('#fffbd8', 185, sunY, 14, 14)
  if (night) oval('#554798', 191, sunY - 4, 12, 12)
  function cloud(x: number, y: number, size: number) {
    const c = phase > 2 ? '#ffb7bb' : '#fffdf3'
    box(c, x, y, size, 3)
    for (let i = 0; i < 6; i++) {
      const w = 4 + random(7)
      const dx = x + random(size - 10) + 4
      oval(c, dx, y - 1, w, 3 + random(7))
    }
    box(c, x - 4, y + 2, size + 7, 2)
    box(phase > 2 ? '#db93be' : '#d7f0ff', x, y + 4, size, 2)
    box(c, x + size + 7, y + 3, 6)
    box(c, x - 12, y + 1, 5)
  }
  ctx.globalAlpha = night ? 0.18 : 0.94
  cloud(4, 38, 47)
  cloud(88, 22, 32)
  cloud(217, 49, 43)
  cloud(123, 53, 24)
  for (let i = 0; i < 18; i++) box('#fffbe5a0', random(256), random(40) + 18, random(17) + 2)
  ctx.globalAlpha = 1
  // Stair-stepped ridges with a sunlit face and broken snow lines.
  function ridge(points: number[], shade: string, light: string, snow = false) {
    let noise = 0
    for (let x = 0; x < WIDTH; x++) {
      const col = (x * (points.length - 1)) / WIDTH
      const slot = Math.floor(col)
      const rise = points[slot + 1] - points[slot]
      noise = Math.max(-2, Math.min(2, noise + random(3) - 1))
      const y = Math.round(points[slot] + rise * (col - slot) + noise * 0.6)
      box(shade, x, y, 1, 125 - y)
      if (rise < 0) box(light, x, y, 1, 4 + random(5) + (1 - col + slot) * 10)
      if (snow && y < 61) box(phase > 2 ? '#f8bad9' : '#f1faff', x, y, 1, Math.min(10, 62 - y) + random(4))
      if (random(4) === 1) box(light, x, y + 12 + random(5), random(3) + 1)
    }
  }
  ridge([60, 43, 59, 48, 68, 61, 76, 58, 66, 50, 73, 53, 65, 57], far, '#ffffff45', true)
  ridge([53, 70, 55, 78, 67, 81, 75, 68, 79, 63, 76, 71, 55], middle, '#b7e5ff55')
  ridge([72, 67, 82, 86, 80, 92, 86, 82, 87, 81, 69], close, '#95ccea40')
  function pine(x: number, y: number, h: number, ink: string, lit: string) {
    box(ink, x - 1, y - h + 3, 2, h - 2)
    for (let i = 1; i < h - 2; i++) {
      const w = Math.round((i % Math.ceil(h / 3)) * 0.22 + i * 0.17)
      box(ink, x - w, y - h + i, 2 * w + 1)
      if (i % 3 !== 0) box(lit, x - w, y - h + i, w)
    }
  }
  for (let x = 0; x < 256; x += 2) {
    const y = 95 + Math.sin(x * 0.038) * 4
    box('#247c75', x, y, 2, 34)
    pine(x, y + 3, 5 + random(12), '#28737b', '#41927c')
  }
  // Village on the left bank, with a Saxon clock tower.
  oval('#75bc54', 59, 117, 99, 26)
  oval('#4d9d4e', 92, 122, 85, 21)
  function cottage(x: number, y: number, w: number) {
    const roof = ['#ab3834', '#315185', '#b45135'][random(3)]
    const h = Math.round(w * 0.46)
    box('#324064', x - 1, y - h, w + 2, h + 2)
    box('#fbe7b9', x, y - h, w, h)
    box('#da9f78', x + w * 0.64, y - h, w * 0.36, h)
    box('#6f414e', x + w - 4, y - h - 5, 2, 5)
    for (let i = 0; i <= h * 0.7; i++) {
      box(roof, x - 2 + i, y - h - i, w + 4 - 2 * i)
      box('#ffab5d', x - 2 + i, y - h - i, 2)
    }
    for (let j = 2; j < w - 2; j += 4) box('#354266', x + j, y - h + 2, 2, h - 3)
    box('#ffd677', x + 2, y - h + 2, 1, 2)
  }
  for (let x = 1; x < 144; x += 11) cottage(x, 97 + random(7), 10 + random(6))
  for (let x = 4; x < 142; x += 17) cottage(x, 109 + random(6), 15 + random(6))
  const tx = 102
  box('#28395f', tx - 2, 68, 18, 40)
  box('#ffefce', tx, 69, 14, 38)
  box('#dfa87d', tx + 10, 69, 5, 38)
  for (let y = 0; y < 21; y++) {
    const w = 1 + Math.floor((y * y) / 46)
    box('#192f63', tx + 6 - w, 49 + y, w * 2 + 1)
    box('#3773a0', tx + 6 - w, 49 + y, w)
  }
  box('#182554', tx + 6, 44, 1, 11)
  box('#ff5f37', tx + 7, 45, 7, 3)
  box('#ffaa47', tx + 7, 48, 4)
  box('#172c52', tx - 3, 69, 20, 2)
  for (let x = tx + 1; x < tx + 13; x += 4) box('#433651', x, 73, 2, 5)
  box('#ae503e', tx - 2, 79, 18, 2)
  oval('#452f43', tx + 6, 87, 5, 5)
  oval('#fff3bc', tx + 6, 87, 4, 4)
  box('#35284d', tx + 6, 84, 1, 4)
  box('#35284d', tx + 6, 87, 3)
  cottage(90, 113, 23)
  cottage(111, 111, 20)
  // River, ripples and the old railway arches.
  box('#298dc4', 0, 119, 256, 73)
  for (let i = 0; i < 218; i++) box(['#50c0d8', '#9de5e4', '#187db4'][random(3)], random(256), 120 + random(46), random(14) + 1)
  for (let x = 145; x < 276; x += 32) {
    for (let i = -16; i < 16; i++) {
      const depth = Math.abs(i) >= 12 ? 28 : Math.round(20 - Math.sqrt(144 - i * i))
      box('#263653', x + i, 102, 1, depth)
      box('#ad8072', x + i, 104, 1, depth - 5)
      box('#f1c59c', x + i, 101 + depth - 4, 1, 2)
    }
    box('#35465b', x + 11, 127, 11, 3)
    box('#fffdd3', x + 10, 130, 14)
  }
  for (let i = 0; i < 72; i++) box('#573e5c55', 130 + random(126), 104 + random(4), random(5) + 1)
  box('#ffe3b1', 126, 102, 130, 1)
  box('#263353', 126, 100, 130, 2)
  for (let x = 128; x < 256; x += 5) box('#263353', x, 97, 1, 3)
  box('#263353', 126, 97, 130)
  // Dense woodland and a grassy bank in the foreground.
  for (let i = 0; i < 42; i++) {
    const x = random(136)
    pine(x, 126 + random(21), 17 + random(28), '#104e54', '#218060')
  }
  for (let i = 0; i < 9; i++) pine(240 + random(22), 137 + random(18), 26 + random(32), '#123b4c', '#1d645c')
  for (let x = -5; x < 37; x += 11) pine(x, 156, 56 + random(37), '#122e44', '#185451')
  for (let x = 0; x < 256; x++) {
    const y = 137 + Math.round(16 * Math.sin(x / 91) + 5 * Math.sin(x / 23)) + random(3)
    box('#133c42', x, y, 1, 192 - y)
    box('#88ce4a', x, y + 2, 1, 192 - y)
    box('#49a748', x, y + 6 + random(6), 1, 192 - y - 4)
    if (x > 153) {
      const road = Math.floor((x - 151) * 0.33)
      box('#dc9658', x, y + 7, 1, road)
      box('#ffd882', x, y + 7, 1, Math.max(1, road - 3))
    }
  }
  for (let i = 0; i < 410; i++) {
    const x = random(256),
      y = 158 + random(34)
    if (x > 151 && y < 181) continue
    box(['#237446', '#c3de49', '#176341'][random(3)], x, y, random(5) + 1, random(2) + 1)
  }
  for (let i = 0; i < 65; i++) {
    const x = random(256),
      y = 188 + random(10)
    oval('#134d43', x, y, 5 + random(7), 4 + random(10))
    oval('#27764a', x - 2, y - 4, 5, 5)
    box('#69ad42', x - 4, y - 8, 3, 2)
    if (i % 3 === 0) {
      box('#ffb233', x, y - 9, 3, 3)
      box('#fff8bb', x + 1, y - 10, 1, 3)
    }
  }
  if (phase > 0) box(['', '#ff9d3420', '#fb655536', '#7f359b55', '#0c155c93'][phase], 0, 0, 256, 192)
  if (phase >= 3) {
    for (let x = tx + 1; x < tx + 13; x += 4) box('#ffda61', x, 74, 1, 3)
    for (let x = 34; x < 137; x += 8) box('#ffd05c', x, 104 + random(3), 2, 2)
  }
}
