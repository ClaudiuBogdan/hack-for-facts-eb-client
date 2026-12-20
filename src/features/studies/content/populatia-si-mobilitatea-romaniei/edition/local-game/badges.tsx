import { count } from './territory'
import type { Round } from './rounds'

// Two equal forts. Neither size nor the number of windows gives away the answer.
export function Fort({ blue, small }: { readonly blue: boolean; readonly small?: boolean }) {
  return (
    <svg
      aria-hidden
      className={
        small
          ? 'h-6 w-8 shrink-0 @sm/round:h-7 @sm/round:w-9'
          : 'h-16 w-24 transition-transform group-hover:motion-safe:-translate-y-1 @md/round:h-20'
      }
      viewBox="0 0 42 32"
      shapeRendering="crispEdges"
    >
      <path fill="#24213a" d="M2 28h3V15H4V9h3v2h2V9h3v2h2V9h2v5h2V8h2V0h1v8h2v6h3V9h2v2h2V9h3v2h2V9h3v6h-1v13h3v2H2z" />
      <path
        fill={blue ? '#239dff' : '#fe8740'}
        d="M21 1h10v1h-1v1h-1v1h1v1h1v1H21zM5 10h1v2h4v-2h1v2h4v2H5zm22 2h4v-2h1v2h4v-2h1v4H27zM19 9h3v2h2v2h2v2H17v-2h1v-2h1z"
      />
      <path fill={blue ? '#80dfff' : '#ffd468'} d="M6 15h8v13H6zm10 1h10v12H16zm12-1h8v13h-8z" />
      <path fill="#fff6e2" d="M6 15h2v13H6zm22 0h2v13h-2zm-11 1h8v2h-8z" />
      <path fill="#211e37" d="M9 17h2v4H9zm22 0h2v4h-2zM18 28v-6h1v-1h4v1h1v6z" />
      <path fill="#347e58" d="M1 27h1v-2h4v2h3v2h24v-2h3v-2h4v2h1v3H1z" />
      <path fill="#85ce50" d="M2 25h4v2H2zm34 0h4v2h-4z" />
    </svg>
  )
}

function crowd(start: number, end: number, columns: number) {
  let path = ''
  for (let i = start; i < end; i++)
    path +=
      'M' +
      ((i % columns) * 10 + 2) +
      ' ' +
      Math.floor(i / columns) * 12 +
      'h3v3h-3zm-1 4h5v1h1v3h-1v-2h-1v5h-1v-3h-1v3h-1v-5h-1v2h-1v-3h1z'
  return path
}

export function Hundred({ people, bars }: { readonly people: number; readonly bars: Round['bars'] }) {
  return (
    <div className="flex items-center gap-4">
      {[10, 20].map((columns) => (
        <svg
          key={columns}
          aria-hidden
          viewBox={columns === 10 ? '0 0 100 120' : '0 0 200 60'}
          className={columns === 10 ? 'w-20 shrink-0 @xs/round:w-24 @sm/round:hidden' : 'hidden w-[54%] shrink-0 @sm/round:block'}
        >
          <path d={crowd(0, people, columns)} className="fill-choropleth-5" />
          <path d={crowd(people, 100, columns)} className="fill-foreground/45" />
        </svg>
      ))}
      <div className="space-y-2 text-sm leading-5">
        {bars.map(([label, n], i) => (
          <div key={label} className="flex items-baseline gap-1.5">
            <span className={'size-2.5 shrink-0 rounded-sm ' + (i ? 'bg-foreground/45' : 'bg-choropleth-5')} />
            <div>
              {label}
              <b className="block tabular-nums">{count(n)}</b>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

export function Coin() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden className="size-6" shapeRendering="crispEdges">
      <path d="M5 0h6v1h2v2h2v2h1v6h-1v2h-2v2h-2v1H5v-1H3v-2H1v-2H0V5h1V3h2V1h2z" fill="#753309" />
      <path d="M5 1h6v1h2v2h1v1h1v6h-1v1h-1v2h-2v1H5v-1H3v-2H2v-1H1V5h1V4h1V2h2z" fill="#ffa414" />
      <path d="M5 1h6v1h2v2h1v5h-1v2h-2v2H5v-1H3v-2H2V5h1V3h2z" fill="#ffdf32" />
      <path d="M3 4h2V2h5v1H6v2H4v3H3z" fill="#fffdb1" />
      <path d="M7 4h3v8H7z" fill="#dc7615" />
      <path d="M7 4h1v7H7z" fill="#ffac12" />
    </svg>
  )
}

// Both years share a scale. Clip the last silhouette instead of rounding the count.
const populationRows = [
  { columns: 12, path: crowd(0, 12, 12), layout: 'w-full @sm/round:hidden' },
  { columns: 20, path: crowd(0, 20, 20), layout: 'hidden w-full @sm/round:block' },
]

export function PopulationStrip({ fraction, latest }: { readonly fraction: number; readonly latest: boolean }) {
  return populationRows.map(({ columns, path, layout }) => {
    // Each 10-unit cell draws the figure from x=1 to x=6. Exclude the gutters from partial fills.
    const filled = columns * fraction
    const whole = Math.floor(filled)
    const clipWidth = whole * 10 + (filled > whole ? 1 + (filled - whole) * 5 : 0)
    return (
      <svg key={columns} aria-hidden viewBox={'0 0 ' + columns * 10 + ' 12'} className={layout}>
        <path d={path} className="fill-foreground/10" />
        <svg width={clipWidth} height={12} overflow="hidden">
          <path d={path} className={latest ? 'fill-primary' : 'fill-muted-foreground'} />
        </svg>
      </svg>
    )
  })
}

export function Housing() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 132 32"
      shapeRendering="crispEdges"
      className="mx-auto w-full max-w-[13rem] @xs/round:max-w-[18rem] @sm/round:max-w-[25rem]"
    >
      <path d="M1 29h130v2H1z" fill="#215f55" />
      <path d="M4 28h124v2H4z" fill="#64b34e" />
      <path d="M28 11h18v17H28zM45 6h27v22H45zM79 13h20v15H79z" className="fill-primary/10" />
      <path d="M10 10h11V8h-3V6h-5v2h-3zM83 5h13V3h-4V1h-5v2h-4zM112 12h9v-2h-2V8h-5v2h-2z" className="fill-sky-200 dark:fill-sky-800" />
      <g fill="#152843">
        <path d="M53 28V4h-1V2h8V0h6v2h10v2h-1v24z" />
        <path d="M70 28V11h-1V9h15v2h-1v17z" />
      </g>
      <path fill="#8bbaf0" d="M54 4h16v23H54zM71 11h9v16h-9z" />
      <path fill="#4465ac" d="M70 4h4v5h-4zM80 11h2v16h-2z" />
      {[6, 11, 16, 21].map((y) => (
        <g key={y} transform={'translate(56 ' + y + ')'}>
          <path fill="#1e3965" d="M0 0h3v3H0zM5 0h3v3H5zM10 0h3v3h-3z" />
          <path fill="#ffdb83" d={y === 6 || y === 21 ? 'M0 0h2v2H0zM10 0h2v2h-2z' : 'M5 0h2v2H5z'} />
        </g>
      ))}
      <path fill="#1e3965" d="M73 13h5v3h-5zM73 18h5v3h-5zM74 23h3v5h-3zM60 25h5v3h-5z" />
      {[16, 90].map((x) => (
        <g key={x} transform={'translate(' + x + ' 10)'}>
          <path fill="#30263a" d="M2 18V9H0V7h2V5h2V3h2V1h2V0h13v2h2v2h2v3h2v2h-2v9zM17 0v-3h3v3z" />
          <path fill="#e35532" d="M3 7V6h2V4h2V2h13v2h2v2h2v1z" />
          <path fill="#ffbc5e" d="M4 7V6h2V4h2V2h2v2H8v2H6v1z" />
          <path fill="#ffe5ab" d="M3 9h15v8H3z" />
          <path fill="#e49c6a" d="M18 9h6v8h-6z" />
          <path fill="#293355" d="M5 11h3v3H5zM10 12h3v6h-3zM14 11h3v3h-3zM20 11h2v3h-2z" />
        </g>
      ))}
      {[5, 43, 83, 117].map((x) => (
        <g key={x} transform={'translate(' + x + ' 12)'}>
          <path fill="#54393a" d="M4 12h2v5H4z" />
          <path fill="#13504d" d="M4 0h2v3h2v3h1v3h1v5H0V9h1V6h1V3h2z" />
          <path fill="#30906e" d="M4 1h1v4H3v3H2v4H1V9h1V6h1V3h1z" />
        </g>
      ))}
    </svg>
  )
}
