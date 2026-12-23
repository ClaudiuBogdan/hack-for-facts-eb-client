/*
 * What the page moves, all of it by transform and opacity. Nothing here hides
 * anything by itself: the chart starts flat only under a block the reveal has
 * marked as pending, off screen (`landing-skin/reveal.tsx`), and what never
 * stops moving is still while its band is away (`data-away`).
 */
const CSS = `
.santa-hat { position: absolute; left: -0.22em; top: -0.73em; width: 1.54em; height: 1.12em; max-width: none; transform: rotate(-13deg); transform-origin: 38% 88%; user-select: none; pointer-events: none; }
[data-xmas='in'] > .santa-hat { animation: santa-hat 0.75s 0.15s both; }
@keyframes santa-hat {
  0% { opacity: 0; transform: translateY(-2.2em) rotate(22deg); animation-timing-function: cubic-bezier(0.5, 0, 0.9, 0.6); }
  12% { opacity: 1; }
  56% { transform: translateY(0.05em) rotate(-17deg) scale(1.05, 0.9); animation-timing-function: ease-out; }
  76% { transform: translateY(-0.05em) rotate(-11deg) scale(0.99, 1.03); animation-timing-function: ease-in-out; }
  100% { transform: rotate(-13deg); }
}
.santa-bubble { animation: santa-pop 0.5s 1s cubic-bezier(0.3, 1.5, 0.5, 1) backwards; transform-origin: 20% 110%; }
@keyframes santa-pop { from { opacity: 0; transform: scale(0.6); } }

.santa-chart { --plot: 200px; --loss: 104px; }
@media (min-width: 40rem) { .santa-chart { --plot: 264px; --loss: 124px; } }
.santa-bar, .santa-cap, .santa-value { transition: transform 0.8s cubic-bezier(0.25, 1.2, 0.45, 1), opacity 0.3s; transition-delay: calc(0.15s + var(--i) * 80ms); }
.santa-bar { transform-origin: 50% 100%; }
.santa-bar[data-loss] { transform-origin: 50% 0; }
.santa-cap, .santa-value { transition-delay: calc(0.75s + var(--i) * 80ms); }
[data-reveal='pending'] .santa-bar { transform: scaleY(0); transition: none; }
[data-reveal='pending'] .santa-cap { transform: translateY(-90px); opacity: 0; transition: none; }
[data-reveal='pending'] .santa-value { opacity: 0; transition: none; }
.santa-share { transform-origin: 0 50%; transition: transform 0.9s 0.25s cubic-bezier(0.2, 0.8, 0.2, 1); }
[data-reveal='pending'] .santa-share { transform: scaleX(0); transition: none; }

.santa-leaves { animation: santa-leave 1.1s ease-in-out infinite alternate; transform-origin: 50% 100%; }
@keyframes santa-leave { from { transform: rotate(-1.6deg); } to { transform: translateY(-5px) rotate(1.6deg); } }

.santa-night { background: linear-gradient(#0a1330, #14234c 78%, #1b2d5c); }
.santa-star { animation: santa-twinkle 2.6s ease-in-out infinite alternate; }
@keyframes santa-twinkle { from { opacity: 0.25; } to { opacity: 0.95; } }
.santa-flight { position: absolute; left: 0; top: 0; width: 100%; animation: santa-cross 19s linear infinite; }
.santa-team { position: absolute; left: 0; top: 0; width: 380px; height: 100px; animation: santa-float 2.2s ease-in-out infinite alternate; }
@keyframes santa-cross { 0% { transform: translate(-352px, 56px); } 74%, 100% { transform: translate(calc(100% + 40px), -30px); } }
@keyframes santa-float { from { translate: 0 -5px; rotate: -4.5deg; } to { translate: 0 5px; rotate: -2.5deg; } }
/* A sheet is one row of moments; the window over it shows one at a time. */
.santa-sheet { position: absolute; overflow: hidden; }
.santa-sheet > img { display: block; height: 100%; width: auto; max-width: none; }
.santa-deer { width: 76px; height: 80px; }
.santa-deer > img { animation: santa-sheet 0.72s steps(12) infinite; }
.santa-sleigh { width: 112px; height: 101px; }
.santa-sleigh > img { animation: santa-sheet 1.5s steps(8) infinite; }
@keyframes santa-sheet { to { transform: translateX(-100%); } }
[data-away] .santa-star, [data-away] .santa-flight, [data-away] .santa-team, [data-away] .santa-sheet > img, [data-away] .xmas-glow, [data-away] .santa-leaves { animation-play-state: paused; }
@media (prefers-reduced-motion: reduce) {
  .santa-hat, .santa-bubble, .santa-leaves, .santa-star, .santa-team, .santa-sheet > img { animation: none !important; }
  .santa-flight { animation: none; transform: translate(calc(50% - 40px), 12px); }
  .santa-bar, .santa-cap, .santa-value, .santa-share { transition: none; }
}
@media (scripting: none) { .santa-hat { animation: none; } }
`

export function SantaStyles() {
  return <style>{CSS}</style>
}
