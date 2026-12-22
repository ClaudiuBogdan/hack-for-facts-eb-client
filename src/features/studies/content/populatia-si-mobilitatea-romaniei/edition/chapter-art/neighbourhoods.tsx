import { Light, Fir, Birds, Clouds, Flats, Hills, Home, Skyline, Street, Tree } from './street'
import { accent, blue, distant, paper } from './palette'

export function Homes() {
  return (
    <>
      <Clouds />
      <Birds />
      <path className={distant} d="M1 22h7v-2h10v2h9v-9h9v7h7v-6h9v6h6v4h5v4H1z" />
      <Tree x={1} />
      <Home x={11} />
      <Flats x={28} y={6} floors={5} />
      <g data-motion="lights">
        <Light d="M30 8h2v2h-2zM34 16h2v2h-2zM38 24h2v2h-2z" />
      </g>
      <g data-motion="neighbours">
        <Light d="M38 12h2v2h-2zM30 20h2v2h-2z" />
      </g>
      <path d="M43 17h1v-1h1v-1h1v-1h1v-1h1v-1h10v1h1v1h1v1h1v1h1v1h1v1h-1v11H44V18h-1zM57 10h3v5h-3z" />
      <path className={paper} d="M46 19h3v3h-3zM51 19h3v3h-3zM56 19h3v3h-3zM46 24h3v3h-3zM51 24h3v5h-3zM56 24h3v3h-3z" />
      <path className={accent} d="M43 17h1v-1h1v-1h1v-1h1v-1h1v-1h9v1h1v1h1v1h1v1h1v2H43zM51 24h3v5h-3z" />
      <path className={blue} d="M44 16h1v-1h1v-1h1v-1h1v-1h9v1h-8v1h-1v1h-1v1h-1v1h-2zM50 16h4v.5h-4zM55 14h2v.5h-2zM51 25h1v3h-1z" />
      <path className="fill-chart-3" d="M44 18h1v11h-1zM44 22h16v.5H44zM60 18h2v11h-2zM50 28h5v1h-5z" />
      <g data-motion="porch">
        <Light d="M46 19h3v3h-3zM56 19h3v3h-3zM46 24h3v3h-3zM23 25h1.5v1.5H23z" />
      </g>
      <path d="M47 19h.5v3H47zM52 19h.5v3H52zM57 19h.5v3H57zM47 24h.5v3H47zM57 24h.5v3H57z" />
      <path className="fill-chart-4" d="M9 26h3v.5H9zM25 25h4v1h-4zM26 26h.5v3H26zM28 26h.5v3H28z" />
      <Street />
    </>
  )
}

export function Metropolis() {
  return (
    <>
      <Clouds />
      <Skyline />
      <Home x={1} y={24} />
      <Flats x={15} y={10} floors={3} />
      <path d="M29 24V9h2V5h2V1h1v4h2v4h2v15zM39 24V7h6v2h2v15z" />
      <path className={paper} d="M31 11h1v9h-1zM33 11h1v9h-1zM35 11h1v9h-1zM41 10h4v1h-4zM41 13h4v1h-4zM41 16h4v1h-4z" />
      <path className={accent} d="M29 9h6v7h-6zM31 5h4v4h-4zM39 7h6v2h-6z" />
      <path className={blue} d="M29 9h6v1h-6zM31 5h4v1h-4zM39 7h6v1h-6z" />
      <Light d="M31 11h1v5h-1zM33 11h1v5h-1zM41 10h4v1h-4zM41 13h2v1h-2z" />
      <Home x={48} y={24} />
      <path d="M1 26h62v1H1zM7 27h3v2H7zM29 27h3v2h-3zM53 27h3v2h-3z" />
      <g data-motion="train">
        <path className={paper} d="M5 16h47v1h2v1h1v1h1v1h1v5H5z" />
        <path d="M6 18h1v-1h44v1h2v1h1v1h1v1h1v4h-3v1h-3v-1H36v1h-3v-1h-8v1h-3v-1H11v1H8v-1H6z" />
        <path
          className={paper}
          d="M8 19h3v2H8zM13 19h3v2h-3zM18 19h3v2h-3zM23 19h3v2h-3zM28 18h1v7h-1zM31 19h3v2h-3zM36 19h3v2h-3zM41 19h3v2h-3zM47 19h4v1h2v1h-6z"
        />
        <path className={accent} d="M6 22h22v2H6zM29 22h27v2H29z" />
        <path className={blue} d="M7 17h21v1H7zM29 17h22v1H29zM6 22h22v.5H6zM29 22h27v.5H29z" />
        <Light d="M8 19h3v2H8zM18 19h3v2h-3zM23 19h3v2h-3zM36 19h3v2h-3zM55 23h1v1h-1z" />
        <path d="M9 20h1v1H9zM14 20h1v1h-1zM20 20h1v1h-1zM32 20h1v1h-1zM37 20h1v1h-1zM49 20h1v1h-1z" />
        <path className="fill-chart-4" d="M11 18h1v6h-1zM21 18h1v6h-1zM34 18h1v6h-1zM44 18h1v6h-1z" />
      </g>
      <Street />
    </>
  )
}

export function Village() {
  return (
    <>
      <svg y="0" height="13" width="64">
        <g data-motion="sun">
          <Light d="M46 2h6v1h2v2h1v6h-1v2h-2v1h-6v-1h-2v-2h-1V5h1V3h2z" />
          <path className={paper} d="M41 8h7v.5h-7zM51 10h6v.5h-6zM44 12h8v.5h-8z" />
        </g>
      </svg>
      <Hills />
      <Birds />
      <path className={distant} data-motion="chimney" d="M12 16v-2h2v2zM14 14v-2h4v2zM18 12v-1h3v1z" />
      <Home x={1} />
      <Fir x={16} />
      <g transform="translate(9 5) scale(.8)">
        <Fir x={16} />
      </g>
      <path d="M32 1h1v2h2v1h-2v3h1v3h1v2h1v2h1v1h1v1h-1v13h-9V16h-1v-1h1v-1h1v-2h1v-2h1V7h1V4h-2V3h2zM37 18h7v1h1v1h1v1h1v1h1v1h-1v6H37z" />
      <path className={paper} d="M30 17h1v3h-1zM32 17h1v3h-1zM34 17h1v3h-1zM31 25h1v-1h1v1h1v4h-3zM39 24h2v3h-2zM43 24h2v3h-2z" />
      <path className={accent} d="M27 15h1v-1h1v-2h1v-2h1V7h3v3h1v2h1v2h1v1h1v1H27zM37 18h7v1h1v1h1v1h1v1h1v1H37z" />
      <path className={blue} d="M28 14h1v-2h1v-2h1V7h1v5h-1v2h-1v1h-2zM37 18h7v1h-7zM37 21h7v.5h-7z" />
      <path className="fill-chart-4" d="M28 16h1v13h-1zM29 21h7v1h-7zM37 23h1v5h-1zM30 28h5v1h-5z" />
      <Light d="M30 17h1v3h-1zM32 17h1v3h-1zM34 17h1v3h-1zM39 24h2v3h-2zM43 24h2v3h-2z" />
      <Tree x={49} />
      <path d="M58 25h1v4h-1zM61 25h1v4h-1zM57 26h6v1h-6z" />
      <Street />
    </>
  )
}
