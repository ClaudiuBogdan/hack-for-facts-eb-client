// Step along the longer axis in SVG units. Every action finishes on the
// authored still so the same scene works without JavaScript.
function travel(x: number, y: number, duration: number, delay = 0) {
  return {
    frames: [{ transform: `translate(${x}px, ${y}px)` }, { transform: 'translate(0, 0)' }],
    duration,
    delay,
    easing: `steps(${Math.max(Math.abs(x), Math.abs(y))}, end)`,
  }
}

function switchFrames(values: number[], duration: number, delay = 0) {
  return { frames: values.map((opacity) => ({ opacity, easing: 'steps(1, end)' })), duration, delay }
}

// One character per pose, held between beats. Repeating the glide pose
// lets each bird coast at a different point in its flight.
function wingCycle(sequence: string, duration: number) {
  const pose = (frame: string) =>
    switchFrames(
      Array.from(sequence, (x) => Number(x === frame)),
      duration,
    )
  return { up: pose('^'), glide: pose('-'), down: pose('v') }
}

const near = wingCycle('^-v-^-v-^------v-^-v-^----v-^', 3360)
const far = wingCycle('----^-v-^-v-^--------^-v-^-v-^-v-^----^', 3145)
export const actions = {
  clouds: travel(-3, 0, 2600),
  nearBird: travel(-22, 6, 3360),
  nearUp: near.up,
  nearGlide: near.glide,
  nearDown: near.down,
  farBird: travel(-34, 6, 3145),
  farUp: far.up,
  farGlide: far.glide,
  farDown: far.down,
  lights: switchFrames([0, 1], 740),
  neighbours: switchFrames([0, 1], 1230),
  porch: switchFrames([0, 1], 340),
  balloon: travel(0, 4, 1100),
  train: travel(-53, 0, 2250),
  sun: travel(0, 11, 1850),
  smoke: travel(2, 2, 1750),
  chimney: travel(-2, 2, 1850),
  total: switchFrames([0, 1, 0, 1], 720, 180),
  coin: travel(0, -7, 450, 640),
  beam: travel(0, -5, 1600, 250),
  bus: travel(-42, 0, 1850),
  doors: switchFrames([1, 0, 1], 1250, 1500),
  flag: {
    frames: [0, -1, -2, -1, 0, 1, 0, -1, -2, -1, 0].map((y) => ({ transform: `translateY(${y}px)`, easing: 'steps(1, end)' })),
    duration: 2100,
  },
  limits: switchFrames([0, 1], 900),
}
