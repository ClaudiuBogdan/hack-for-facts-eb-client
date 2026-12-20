import { useId } from 'react'

/** One continuous landscape, from the apartment blocks to the village station. */
export function Horizon() {
  const id = useId()
  const ref = (name: string) => `url(#${id}-${name})`
  return (
    <svg
      viewBox="0 0 360 100"
      shapeRendering="crispEdges"
      aria-hidden="true"
      className="w-full max-w-[min(94%,390px)] justify-self-end @min-[761px]/edition:-mb-1.75 @min-[761px]/edition:max-w-none"
    >
      <defs>
        <pattern id={id + '-windows'} width="6" height="6" patternUnits="userSpaceOnUse">
          <path d="M1 1h3v3H1z" fill="var(--ink)" />
          <path d="M1 4h4v1H1z" fill="white" />
        </pattern>
        <pattern id={id + '-hill'} width="4" height="4" patternUnits="userSpaceOnUse">
          <path d="M0 0h1v1H0zM2 2h1v1H2z" fill="var(--middle)" />
        </pattern>
        <g id={id + '-pine'}>
          <path d="M4 0h2v3h1v3h1v3H7v1h2v3h1v2H0v-2h1v-3h2V9H2V6h1V3h1Z" fill="var(--ink)" />
          <path d="M4 1h1v14H0v-2h2v-3h2V9H2V6h1V3h1Z" fill="var(--blue)" />
          <path d="M4 15h2v4H4z" fill="var(--ink)" />
        </g>
        <g id={id + '-house'}>
          <path d="M0 7h20v10H0z" fill="var(--paper)" />
          <path d="M11 7h9v10h-9zM2 11h2v3H2zM7 11h2v6H7z" fill="var(--ink)" />
          <path d="M13 11h2v3h-2zM17 11h2v3h-2z" fill="var(--light)" />
          <path d="M0 7h2V5h2V3h2V1h10v2h2v2h2v2h2v2H-1V7z" fill="var(--red)" />
          <path d="M1 9h10V7H9V5H7V3H5v2H3v2H1Z" fill="var(--paper)" />
          <path d="M5 6h2v2H5zM14 -1h2v4h-2z" fill="var(--ink)" />
        </g>
      </defs>
      <path d="M260 14h12v2h4v3h3v4h2v12h-2v4h-3v3h-4v2h-12v-2h-4v-3h-3v-4h-2V23h2v-4h3v-3h4z" fill="var(--red)" />
      <path
        fill="var(--light)"
        d="M21 79V63h30v-6h36v-5h28v-8h30v-5h9v-4h8v-4h8v4h6v4h10v5h12v-4h9v-5h8v-5h6v-4h5v-4h4v4h6v4h6v5h10v4h9v4h13v-4h12v-4h11v5h10v6h12v4h9v6h9v23Z"
      />
      <path
        fill="var(--middle)"
        d="M108 76V51h20v-6h9v4h12v5h11v4h17v-6h15v-4h8v-4h12v-3h8v-4h8v-3h4v5h7v4h10v4h11v5h20v-3h25v-4h4v5h6v5h18v6h8v15Z"
      />
      <path
        fill="var(--paper)"
        d="M212 34h4v-4h5v-4h5v-4h4v4h6v4h4v3h-7v-2h-5v-3h-3v4h-5v2zM164 14h9v-4h12v2h5v3h12v2h-38zM286 23h10v-3h6v-3h11v5h10v2h-37z"
      />
      <path fill={ref('hill')} d="M108 68h34V52h54V45h42v8h57v-6h18v12h22v18H108z" />
      {[23, 44, 55, 76, 108, 124, 145, 174, 183, 221, 248, 255, 262, 292, 310, 318, 336].map((x, i) => (
        <use key={x} href={'#' + id + '-pine'} transform={`translate(${x} ${57 + (i % 4) * 3}) scale(${0.55 + (i % 3) * 0.18})`} />
      ))}
      {[
        [31, 47, 19],
        [54, 34, 22],
        [74, 17, 18],
        [95, 42, 18],
        [110, 27, 24],
        [139, 49, 21],
        [14, 60, 24],
        [41, 55, 25],
        [84, 52, 22],
        [122, 56, 25],
      ].map(([x, y, w]) => (
        <g key={x} transform={`translate(${x} ${y})`}>
          <rect width={w} height={80 - y} fill="var(--light)" />
          <rect x={w - 6} width="6" height={80 - y} fill="var(--blue)" />
          <rect width={w - 6} height={80 - y} fill={ref('windows')} />
          <path d={`M-1 0h${w + 2}v2H-1zM4 -3h6v3H4z`} fill="var(--ink)" />
          <path d="M1 7h3v3H1zM7 13h3v3H7z" fill="var(--red)" />
        </g>
      ))}
      <path d="M0 80h37v-3h109v-4h36v-4h24v4h44v-4h30v-3h26v5h25v6h29v5H0Z" fill="var(--blue)" />
      <path d="M278 55h12v18h-12zM280 45h8v14h-8z" fill="var(--paper)" />
      <path d="M277 48h2v-4h2v-6h2v-9h2v9h2v6h2v4h2v2h-14zM283 54h2v5h-2z" fill="var(--ink)" />
      {[
        [154, 60],
        [178, 56],
        [198, 60],
        [236, 54],
        [259, 60],
        [291, 56],
        [316, 62],
      ].map(([x, y]) => (
        <use key={x} href={'#' + id + '-house'} x={x} y={y} />
      ))}
      {[7, 26, 66, 100, 147, 172, 211, 223, 248, 307, 336, 345].map((x, i) => (
        <use key={x} href={'#' + id + '-pine'} transform={`translate(${x} ${64 - (i % 3) * 4}) scale(${0.8 + (i % 3) * 0.27})`} />
      ))}
      <path d="M0 83h360v2H0zM15 88h81v1H15zM138 89h130v2H138zM283 87h66v1h-66z" fill="var(--ink)" />
      <g className="motion-safe:starting:-translate-x-[46%] motion-safe:transition-transform motion-safe:duration-[4800ms] motion-safe:ease-[cubic-bezier(.16,.68,.26,1)]">
        <path d="M63 80v-8h85v2h4v2h3v2h3v3H63z" fill="var(--paper)" />
        <path d="M63 72h85v2H63zM63 79h95v2H63z" fill="var(--red)" />
        {Array.from({ length: 14 }, (_, i) => (
          <path key={i} d={`M${65 + i * 6} 75h4v3h-4zM${65 + i * 6} 81h3v2h-3z`} fill="var(--ink)" />
        ))}
        <path d="M88 73h2v8h-2zM118 73h2v8h-2zM147 75h5v2h-5z" fill="var(--ink)" />
      </g>
      <path
        d="M47 13h3v2h2v2h-4v-2h-1zm5 2h2v-2h4v2h-3v2h-3zM31 25h3v2h3v-2h3v2h-2v2h-5v-2h-2zM195 28h3v2h3v-2h3v2h-2v2h-5v-2h-2z"
        fill="var(--ink)"
      />
    </svg>
  )
}
