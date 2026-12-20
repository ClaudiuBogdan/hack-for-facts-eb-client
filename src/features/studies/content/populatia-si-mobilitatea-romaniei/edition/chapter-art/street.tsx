import { accent, blue, distant } from './palette'
export function Light({ d }: { readonly d: string }) {
  return (
    <>
      <path d={d} className="fill-accent-foreground" />
      <path d={d} className="fill-status-partial-fg/50" />
    </>
  )
}

export function Street() {
  return (
    <>
      <path className="fill-chart-4" d="M1 29h62v1H1z" />
      <path d="M4 29h14v.5H4zM27 29h23v.5H27zM58 29h3v.5h-3z" />
      <path className={distant} d="M6 30h18v.5H6zM28 30h8v.5h-8zM45 30h12v.5H45zM9 31h5v.5H9zM16 31h3v.5h-3zM39 31h13v.5H39z" />
    </>
  )
}

export function Clouds() {
  return (
    <g data-motion="clouds">
      <path className="fill-foreground/10" d="M2 9h3V8h2V6h2V5h5v1h2v1h1v1h2v1h4v1H2zM43 6h3V5h3V4h2V3h5v1h2v2h3v1H43z" />
      <path className="fill-foreground/10" d="M4 9h7V8h4V7h2v1h2v1h3v1H4zM46 6h7V5h5v1h2v1H46zM1 11h6v.5H1zM9 11h2v.5H9zM55 8h8v.5h-8z" />
    </g>
  )
}

// Two simple arcs, drawn at different distances. The tips flatten out
// between beats, while the centre of the silhouette stays in place.
function Bird({ distance }: { readonly distance: 'near' | 'far' }) {
  return (
    <g data-motion={distance + 'Bird'}>
      <path data-motion={distance + 'Up'} d="M0 3V2h2V1h4v1h2v1h1V2h2V1h4v1h2v1h-5v1h-2v1H7V4H5V3z" />
      <path className="opacity-0" data-motion={distance + 'Glide'} d="M0 3V2h6v1h5V2h6v1h-4v1h-3v1H7V4H4V3z" />
      <path className="opacity-0" data-motion={distance + 'Down'} d="M0 6V5h2V4h3V3h7v1h3v1h2v1h-3V5h-3V4h-1v1H7V4H6v1H3v1z" />
    </g>
  )
}

export function Birds() {
  return (
    <>
      <g transform="translate(11 4) scale(.5)">
        <Bird distance="near" />
      </g>
      <g transform="translate(21 1) scale(.375)">
        <Bird distance="far" />
      </g>
    </>
  )
}

export function Tree({ x, y = 29 }: { readonly x: number; readonly y?: number }) {
  return (
    <g transform={`translate(${x} ${y - 14}) scale(.5)`}>
      <path className="fill-chart-4" d="M4 26h12v1h2v1H3v-1h1z" />
      <path d="M6 0h5v1h2v2h2v4h2v3h1v7h-2v3h-3v2h-3v6H8v-6H5v-1H2v-3H0v-8h1V7h2V3h2V1h1z" />
      <path className="fill-chart-3" d="M6 0h5v2h2v5h1v3h-2v4h-2v2H7v2H3v-1H0v-7h1V7h2V3h2V1h1z" />
      <path className="fill-chart-4" d="M6 1h4v2h2v2H9v2H7v4H5v2H2v-3h1V7h1V4h2zM8 9h2v2H8zM3 15h2v1H3z" />
      <path d="M8 18h1v-6h1v3h1v-1h2v1h-1v1h-2v5H8v-2H6v-2H5v-2h1v1h1v1h1z" />
    </g>
  )
}

export function Fir({ x, y = 29 }: { readonly x: number; readonly y?: number }) {
  return (
    <g transform={`translate(${x} ${y - 12}) scale(.5)`}>
      <path d="M7 0h2v3h1v2h1v2h1v2h1v1h-2v2h2v2h1v2h-2v1h2v2h2v2H9v3H7v-3H0v-2h2v-2h2v-1H2v-2h1v-2h2v-2H3V9h1V7h1V5h1V3h1z" />
      <path className="fill-chart-3" d="M7 0h1v7H7v2H5V7h1V4h1zM6 10h3v2H7v2H4v-1h1v-2h1zM5 16h4v1H7v2H3v-1h2z" />
    </g>
  )
}

export function Home({ x, y = 29 }: { readonly x: number; readonly y?: number }) {
  return (
    <g transform={`translate(${x} ${y - 12}) scale(.5)`}>
      <path d="M1 11h28v13H1zM22 0h4v8h-4zM21 0h6v2h-6z" />
      <path className="fill-chart-4" d="M2 11h15v12H2z" />
      <path className="fill-accent-foreground" d="M3 11h12v11H3z" />
      <path className={accent} d="M0 10h2V8h2V6h2V4h2V2h2V1h10v2h2v2h2v2h2v2h2v2h2v2H0z" />
      <path className={blue} d="M0 10h2V8h2V6h2V4h2V2h2V1h9v2h-8v2H9v2H7v2H5v2H0zM13 5h4v1h-4zM18 7h3v1h-3zM22 10h3v1h-3z" />
      <path className="fill-accent-foreground" d="M5 11h2V9h2V7h2v2h2v2h2v2H5z" />
      <path d="M9 10h2v2H9zM4 15h4v5H4zM10 15h4v9h-4z" />
      <path className={blue} d="M11 16h2v7h-2zM19 15h3v5h-3zM24 15h3v5h-3z" />
      <Light d="M5 16h2v3H5zM19 16h3v3h-3z" />
      <path className="fill-chart-3" d="M2 13h15v1H2zM3 20h6v1H3zM9 23h6v1H9zM23 2h2v2h-2z" />
    </g>
  )
}

export function Flats({ x, y, floors }: { readonly x: number; readonly y: number; readonly floors: number }) {
  const height = 4 * floors + 3
  const windows = Array.from({ length: floors }, (_, i) => `M2 ${i * 4 + 2}h2v2H2zM6 ${i * 4 + 2}h2v2H6zM10 ${i * 4 + 2}h2v2h-2z`).join('')
  return (
    <g transform={`translate(${x} ${y})`}>
      <path d={`M3 -2h5v2H3zM10 -1h2v1h-2zM0 0h14v1h-1v${height - 1}H1V1H0zM11 -4h.5v4H11zM10 -3h2.5v.5H10z`} />
      <path className={accent} d={`M1 1h12v${height - 1}H1z`} />
      <path className="fill-accent/50" d={`M9 1h4v${height - 1}H9z`} />
      <path className={blue} d="M0 0h14v.5H0zM3 -2h5v.5H3z" />
      <path className="fill-accent/70" d={windows} />
      <path
        className="fill-accent-foreground/40"
        d={Array.from({ length: floors }, (_, i) => `M1 ${i * 4 + 4}h4v.5H1zM6 ${i * 4 + 2}h2v.5H6zM10 ${i * 4 + 4}h2v.5h-2z`).join('')}
      />
      <Light d={`M6 2h2v2H6zM2 10h2v2H2zM6 ${height - 3}h2v3H6z`} />
      <path d={`M5 ${height - 3}h4v.5H5zM7 ${height - 3}h.5v3H7z`} />
    </g>
  )
}

export function Hills() {
  return (
    <>
      <path className="fill-foreground/10" d="M1 18h3v-2h3v-2h4v-2h3v-2h4v2h3v2h4v2h6v2h8v-2h4v-2h3v-2h5v-2h6v2h3v2h3v13H1z" />
      <path className={distant} d="M1 15h4v1h5v2h5v1h8v2h15v-1h6v-2h6v-2h7v-2h6v14H1z" />
      <path className="fill-chart-4" d="M1 21h7v1h8v2h7v1h21v-2h8v-2h6v-2h5v9H1z" />
      <path className="fill-background/60" d="M5 22h3v1H5zM18 22h7v1h-7zM39 23h5v.5h-5zM51 18h5v.5h-5zM59 16h4v.5h-4z" />
    </>
  )
}

export function Skyline() {
  return (
    <>
      <path className="fill-foreground/10" d="M1 23h3v-5h3v-4h5v2h3v4h4v-9h7v4h3v3h4v-5h7v8h4V11h4V9h3v2h1v5h5v4h6v8H1z" />
      <path className={distant} d="M1 20h6v1h5v-4h5v2h6v-4h4v2h5v-5h5v6h6v-3h6v4h5v-2h6v3h3v8H1z" />
      <path className="fill-background/70" d="M13 18h1v1h-1zM15 18h1v1h-1zM20 13h1v1h-1zM22 13h1v1h-1zM55 18h3v.5h-3z" />
    </>
  )
}
