import { brush } from './valley'

type Surface = CanvasRenderingContext2D
// Every row is a run of coloured cells. The tail, face and scarf are separate
// so a blink or a hop never scales individual pixels.
const inks: Record<string, string> = {
  '#': '#211d37',
  o: '#ef6225',
  a: '#ff9e31',
  r: '#bd3b24',
  w: '#fff7dd',
  s: '#edbc91',
  b: '#2166c9',
  n: '#143b87',
  c: '#6de4ff',
  y: '#ffda39',
}
function sprite(ctx: Surface, x: number, y: number, rows: string[]) {
  for (const [i, row] of rows.entries()) {
    for (let start = 0; start < row.length;) {
      const ink = row[start]
      let end = start + 1
      while (row[end] === ink) end++
      if (inks[ink]) {
        ctx.fillStyle = inks[ink]
        ctx.fillRect(x + start, y + i, end - start, 1)
      }
      start = end
    }
  }
}

const head = [
  '..###..................###',
  '..#a##................##o#',
  '..#aaa##............##ooo#',
  '..#awwaa##........##oowwo#',
  '..#awwwaaa########ooowwwo#',
  '..#awwswaaaaaaaaaaoowwswo#',
  '..#owsswaaaaaaaaaaoowsswo#',
  '..#oowwaaaaaaaaaooooowwoo#',
  '...#ooaaaaaaaooooooooooo#',
  '...#oaaaaaaaoooooooorooo#',
  '..#oaaaaoooooooooooooooo#',
  '..#oaaaooooooooooooooowww#',
  '.#wwooooooooooowwoooowwww#',
  '.#wwwooooooooowwwwoowwwww#',
  '#wwwwwooooowww####wwwwwww#',
  '.#wwwwwwwwwwwww##wwwwwww#',
  '..##wwwwwwwwwwwwwwwwww##',
  '....##sswwwwwwwwwwwss##',
  '......###ssssssssss##',
  '.........##########',
]
const body = [
  '.......###########',
  '.....##bbcccccccbb##',
  '....#cbbbbbbbbbbbbnb##',
  '...#bbnnnnnnnnnnnnnnb#',
  '..#cbn##oooowwwwoor##',
  '..#bbn#oaoowwwwwwor#',
  '..#bbn#oaoowwwwwwor#',
  '..#nbn#ooorwwwwwwrr#',
  '..#nbn#rrr#wwwwwrrr#',
  '...###o###osssssoor#',
  '.....#ooooor###rror#',
  '.....#rrrrr#..#rrrr#',
  '.....#######..######',
]
const tail = [
  '..###',
  '.#www##',
  '#wwwwww#',
  '#wwwwwss#',
  '#wwwwssso#',
  '#wwsoosoo#',
  '#wsooaaooo#',
  '.#ooaaaoooo##',
  '.#ooaaaoooooo##',
  '..#ooaoooooooo##',
  '..#roooooooorrr#',
  '...#rroooorrrr#',
  '....##rrrrrr##',
  '......######',
]
export function fox(ctx: Surface, t: number, correct: boolean | null, elapsed: number) {
  const { box, oval } = brush(ctx)
  const jump = correct ? Math.max(0, Math.sin(Math.min(1, elapsed / 540) * Math.PI)) * 14 : 0
  oval('#155346', 83, 167, 40, 5)
  ctx.save()
  ctx.translate(39, 105 - Math.round(jump))
  ctx.scale(2, 2)
  sprite(ctx, 0, 16 + Math.round(Math.sin(t / 430)), tail)
  sprite(ctx, 11, 18, body)
  const nod = correct === false && elapsed < 540 ? Math.round(Math.sin(elapsed / 55)) : 0
  ctx.translate(nod, Math.round(Math.sin(t / 580) * 0.7))
  sprite(ctx, 10, 0, head)
  for (const x of [19, 30]) {
    if (t % 3700 > 3550 || (correct && elapsed < 900)) {
      box(inks['#'], x - 1, 12, 4)
      if (correct) {
        box(inks['#'], x, 11, 2)
        box(inks.o, x, 12, 2)
      }
    } else {
      box(inks['#'], x, 10, 3, 4)
      box('#fff', x + 1, 10)
    }
  }
  box('#ff9267', 17, 14, 2)
  box('#ff9267', 32, 14, 2)
  box(inks['#'], 25, 16, 2)
  sprite(ctx, 22, 21, ['###', '#y#', '###'])
  ctx.restore()
}

export function train(ctx: Surface, t: number) {
  const { box, oval } = brush(ctx)
  const x = Math.floor((t / 75 + 96) % 220) + 114
  ctx.save()
  ctx.beginPath()
  ctx.rect(131, 60, 125, 40)
  ctx.clip()
  for (let i = 0; i < 5; i++) {
    const dx = x - i * 28
    box('#1b2748', dx - 26, 89, 27, 10)
    box(i ? '#ce4236' : '#f55432', dx - 25, 90, 25, 7)
    box('#ffdf9a', dx - 25, 95, 25, 1)
    box('#253463', dx - 26, 88, 26, 2)
    for (let k = 0; k < 4; k++) {
      box('#192f56', dx - 23 + k * 6, 91, 4, 3)
      box('#ade1ef', dx - 23 + k * 6, 91, 3, 2)
      box('#232441', dx - 23 + k * 6, 99, 3)
    }
  }
  box('#1e2844', x - 11, 85, 11, 11)
  box('#24577f', x - 9, 86, 8, 7)
  box('#ffe687', x - 7, 87, 5, 4)
  box('#1e2844', x - 13, 84, 14, 2)
  box('#202b45', x, 89, 12, 10)
  box('#39739a', x, 90, 11, 3)
  box('#f46922', x, 95, 13, 2)
  box('#fff4ab', x + 11, 91, 2, 2)
  box('#182546', x + 6, 84, 4, 6)
  box('#182546', x + 5, 83, 6, 2)
  for (let i = -1; i <= 1; i++) {
    oval('#18223b', x + i * 7, 97, 3, 3)
    box('#abb9bc', x + i * 7, 96, 2, 2)
  }
  for (let i = 0; i < 6; i++) {
    const age = (i + t / 400) % 6
    ctx.globalAlpha = 1 - age / 6
    oval('#fffbe5', x + 8 - age * 6, 81 - age * 3, 2 + Math.floor(age), 2 + Math.floor(age * 0.6))
  }
  ctx.restore()
}

export function effects(ctx: Surface, t: number, correct: boolean | null, elapsed: number, target: { x: number; y: number }) {
  const { box, oval } = brush(ctx)
  for (let i = 0; i < 3; i++) {
    const x = ((t / (140 + i * 18) + 40 + i * 22) % 282) - 12,
      y = 31 + i * 6 + Math.sin(t / 850 + i) * 3
    const flap = Math.sin(t / (130 + 19 * i) + i * 2) > 0.5 ? -2 : -1
    box('#263858', x, y, 3)
    box('#263858', x - 1, y - 1)
    box('#263858', x + 3, y - 1)
    box('#263858', x - 3, y + flap, 2)
    box('#263858', x + 4, y + flap, 2)
  }
  for (let i = 0; i < 12; i++) {
    const x = 139 + ((i * 29 + Math.floor(t / 370)) % 103)
    box('#cbffec', x, 132 + ((i * 7) % 14), 2 + (i % 4))
  }
  for (let i = 0; i < 6; i++) {
    const x = 33 + i * 22,
      y = 88 + ((i * 29) % 64)
    const size = Math.round(Math.sin(t / 230 + i * 1.7) * 2)
    if (size < 1) continue
    box('#fff7ab', x - size, y, 2 * size + 1)
    box('#fff7ab', x, y - size, 1, 2 * size + 1)
  }
  if (!correct || elapsed > 1450) return
  // A spinning coin rises out of the jump, then vanishes into the score.
  const progress = Math.min(1, elapsed / 950)
  if (progress < 1) {
    const x = 86 - (86 - target.x) * progress * progress
    const y = 101 - (101 - target.y) * (1 - (1 - progress) ** 3)
    const w = Math.round(2 + 6 * Math.abs(Math.cos(progress * Math.PI * 3)))
    oval('#603318', x, y, w + 1, 10)
    oval('#ec8309', x, y, w, 9)
    oval('#ffdf32', x, y - 1, w, 8)
    box('#fffec1', x - w + 1, y - 4, 2, 4)
    if (w > 5) box('#df780f', x, y - 5, 2, 9)
  }
  const p = elapsed / 1450
  const colors = ['#ffdb23', '#fffeea', '#ff5382', '#47eeff', '#a2ff56']
  for (let i = 0; i < 46; i++) {
    const angle = i * 2.39
    const x = 87 + Math.cos(angle) * p * (70 + i * 5)
    const y = 120 - p * (280 + Math.sin(angle) * 160) + p * p * 490
    box(colors[i % 5], x, y, 2 + (i % 3), 2 + (Math.floor(t / 90 + i) % 3))
  }
}

// A small trophy on the bank, with one burst of stars per correct answer.
export function finale(ctx: Surface, elapsed: number, score: number) {
  const { box, oval } = brush(ctx)
  if (score === 0) return
  const lift = elapsed < 480 ? Math.round(16 * Math.sin((Math.PI * elapsed) / 480)) : 0
  oval('#202145', 162, 168, 24, 4)
  ctx.save()
  ctx.translate(141, 126 - lift)
  ctx.scale(2, 2)
  sprite(ctx, 0, 0, [
    '....#############',
    '....#wwyyyyyyyya#',
    '.####yyyyyyyyyaa####',
    '#yyy#ywwyyyyyyaa#yyya#',
    '#y###ywyyyyyyaaa###a#',
    '#y#.#yyyyyyyyaaa#.#a#',
    '#yy##yyyyyyyaaaa##aa#',
    '.#yy#ayyyyyaaaaa#aa#',
    '..####ayyyyaaaa####',
    '......#aaaaaaa#',
    '.......#######',
    '.........#y#',
    '.........#a#',
    '.......#######',
    '......#yyyyyaa#',
    '.....###########',
    '.....#orrrrrrrr#',
    '.....#rryyyyyrr#',
    '.....#rrrrrrrrr#',
    '.....###########',
  ])
  ctx.restore()
  if (elapsed > 3400) return
  for (let k = 0; k < score; k++) {
    const p = (elapsed - 430 * k) / 1200
    if (p < 0 || p >= 1) continue
    ctx.globalAlpha = Math.min(1, (1 - p) * 3)
    const color = ['#ffda39', '#62eafa', '#ff7899', '#fffcda', '#9fff93'][k]
    for (let i = 0; i < 20; i++) {
      const radius = (i % 2 ? 34 : 24) * (1 - (1 - p) ** 3)
      const x = 75 + ((k * 71) % 145) + Math.cos((i * Math.PI) / 10) * radius
      const y = 43 + (k % 2) * 13 + Math.sin((i * Math.PI) / 10) * radius + p * p * 20
      box(color, x, y, 2, 2)
      if (i % 2) box('#fff', x, y + 3)
    }
    ctx.globalAlpha = 1
  }
}
