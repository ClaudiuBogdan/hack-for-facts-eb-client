import { Light, Birds, Hills, Home, Street } from './street'
import { accent, blue, distant, paper } from './palette'

export function Budget() {
  return (
    <>
      {/* Itemised bill with a folded corner, behind a pocket calculator. */}
      <path d="M3 3h16v2h2v2h2v2h2v20H3z" />
      <path className={paper} d="M5 5h12v6h6v16H5z" />
      <path className={blue} d="M19 6h1v1h1v2h-2zM7 8h7v2H7zM7 23h10v2H7z" />
      <path className={distant} d="M7 13h12v1H7zM7 16h8v1H7zM7 19h12v1H7z" />
      <path className={paper} d="M18 5h25v24H18z" />
      <path d="M21 6h19v1h1v22H20V7h1z" />
      <path className={paper} d="M22 8h17v6H22zM23 16h3v2h-3zM28 16h3v2h-3zM33 16h5v2h-5zM23 20h3v2h-3zM28 20h3v2h-3zM23 24h3v2h-3zM28 24h3v2h-3z" />
      <path className={accent} d="M33 20h5v6h-5z" />
      <path className={paper} d="M34 22h3v1h-3zM34 24h3v1h-3z" />
      <path data-motion="total" d="M26 10h2v2h-2zM29 10h2v2h-2zM32 10h2v2h-2zM35 10h2v2h-2z" />
      {/* A coin settles onto the stack. */}
      {[25, 21, 17, 13].map(y => (
        <g key={y} transform={'translate(45 ' + y + ')'}>
          <g data-motion={y === 13 ? 'coin' : undefined}>
            <path d="M1 0h14v1h1v2h-1v1H1V3H0V1h1z" />
            <path className={accent} d="M1 1h14v2H1z" />
            <path className={blue} d="M3 1h3v2H3zM7 1h1v2H7z" />
          </g>
        </g>
      ))}
      <Street />
    </>
  )
}

export function Construction() {
  return (
    <>
      <path className={distant} d="M2 25h4v-5h7v-4h6v5h8v-8h8v7h5v-4h5v12H2z" />
      <path className={distant} data-motion="smoke" d="M58 10h3V8h-3zM54 8h4V6h-4zM49 6h5V4h-5zM46 4h3V3h-3z" />
      {/* Jib, counterweight and lattice mast */}
      <path d="M1 6h37v2H1zM2 8h6v4H2zM9 29V2h1V1h3v1h1v27h-2V5h-1v24zM14 8h5v5h-5zM7 27h9v2H7z" />
      <path d="M4 5h2V4h2V3h2v1H8v1H6v1H4zM13 2h4v1h4v1h5v1h5v1h-6V5h-5V4h-4V3h-3zM11 9h1v2h-1zM11 13h1v2h-1zM11 17h1v2h-1zM11 21h1v2h-1zM11 25h1v2h-1z" />
      <path className={accent} d="M1 6h37v2H1zM15 9h3v2h-3z" />
      <path d="M18 19h20v2h-1v3h1v2h-1v3h-2v-3h-6v3h-2v-3h-6v3h-2v-3h-1v-2h1v-3h-1z" />
      <path className={paper} d="M21 21h6v3h-6zM29 21h6v3h-6z" />
      <path className={blue} d="M1 6h37v.5H1zM15 9h2v1h-2zM9 8h1v19H9zM18 19h20v.5H18zM18 24h20v.5H18z" />
      <path className="fill-chart-3" d="M21 21h1v3h-1zM29 21h1v3h-1zM21 26h1v3h-1zM29 26h1v3h-1zM14 13h5v.5h-5z" />
      <svg y="8" width="64" height="12" viewBox="0 8 64 12">
        <g data-motion="beam">
          <path d="M27 8h2v6h2v1h2v1h1v1h-2v-1h-2v-1h-4v1h-2v1h-2v-1h1v-1h2v-1h2z" />
          <path className={accent} d="M20 17h16v2H20z" />
          <path className={blue} d="M20 17h16v.5H20z" />
        </g>
      </svg>
      <path d="M40 21h2v-1h2v-1h2v-1h2v3h2v-1h2v-1h2v-1h2v3h1V11h5v18H40z" />
      <path className={paper} d="M42 23h3v3h-3zM47 23h3v3h-3zM52 23h3v3h-3zM57 23h3v3h-3zM57 13h5v1h-5zM57 16h5v1h-5z" />
      <path className={accent} d="M40 21h2v-1h2v-1h2v-1h2v4h-8zM48 21h2v-1h2v-1h2v-1h2v4h-8zM57 11h5v2h-5zM57 14h5v2h-5zM57 17h5v5h-5z" />
      <path className={blue} d="M57 11h1v11h-1zM40 21h8v.5h-8zM48 21h8v.5h-8z" />
      <Light d="M42 23h3v3h-3zM47 23h3v3h-3zM57 23h3v3h-3z" />
      <path d="M43 23h.5v3H43zM48 23h.5v3H48zM53 23h.5v3H53zM58 23h.5v3H58z" />
      <Street />
    </>
  )
}

export function TownHall() {
  return (
    <>
      <Hills />
      <Birds />
      <Home x={1} />
      <Home x={48} />
      <path d="M31 1h1v9h-1zM20 15h2v-1h2v-1h2v-1h2v-1h2v-1h4v1h2v1h2v1h2v1h2v1h2v2H20zM21 18h22v1H21zM22 19h3v7h-3zM27 19h3v7h-3zM34 19h3v7h-3zM39 19h3v7h-3zM21 26h22v1H21zM20 27h24v1h1v1H19v-1h1z" />
      <path className={accent} d="M20 15h2v-1h2v-1h2v-1h2v-1h2v-1h4v1h2v1h2v1h2v1h2v1h2v2H20zM22 18h20v1H22z" />
      <path className={blue} d="M20 15h2v-1h2v-1h2v-1h2v-1h2v-1h4v1h-3v1h-2v1h-2v1h-2v1h-2v1h-3zM20 16h24v.5H20z" />
      <path className="fill-chart-4" d="M22 19h1v7h-1zM27 19h1v7h-1zM34 19h1v7h-1zM39 19h1v7h-1zM21 27h22v.5H21zM20 28h24v.5H20z" />
      <path className={accent} d="M30 22h1v-1h2v1h1v4h-4z" />
      <Light d="M31 22h2v2h-2z" />
      <path className={paper} d="M31 13h2v2h-2z" />
      <path className={accent} d="M32 2h5v5h-5z" />
      <path className={accent} data-motion="flag" d="M37 3h6V2h2v5h-2v1h-6z" />
      <path className={blue} d="M32 2h5v1h-5zM32 3h1v4h-1z" />
      <path
        className="fill-muted-foreground"
        data-motion="limits"
        d="M17 11h1v3h-1zM17 16h1v3h-1zM17 21h1v3h-1zM17 26h1v3h-1zM46 11h1v3h-1zM46 16h1v3h-1zM46 21h1v3h-1zM46 26h1v3h-1z"
      />
      <Street />
    </>
  )
}
