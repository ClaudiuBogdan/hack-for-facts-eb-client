import { Light, Birds, Clouds, Skyline, Street, Tree } from './street'
import { accent, blue, distant, paper } from './palette'

export function Generations() {
  return (
    <>
      <Clouds />
      <path className="fill-foreground/10" d="M1 22h3v-2h3v2h4v3h7v-2h3v-3h4v4h19v-5h5v3h6v-8h3v-2h3v3h2v12H1z" />
      <path className={distant} d="M1 25h2v-2h4v2h3v3h45v-3h6v-2h2v6H1z" />

      {/* A child and a balloon */}
      <path d="M8 10h1v3h1v3h1v4h-1v-4H9v-3H8z" />
      <g data-motion="balloon">
        <path className={accent} d="M6 1h5v1h1v1h1v5h-1v1h-1v1H9v1h1v1H7v-1h1v-1H6V9H5V8H4V3h1V2h1z" />
        <path className={paper} d="M6 4h1V3h2v1H7v2H6z" />
        <path className={blue} d="M6 1h5v1H6zM5 2h1v1H5zM4 3h1v4H4zM7 6h2v1H7zM10 4h1v1h-1z" />
        <path className="fill-accent/30" d="M12 5h1v3h-1v1h-1v1H7V9h3V8h1V7h1z" />
      </g>
      <path d="M14 15h4v1h1v3h-1v1h-4v-1h-1v-3h1zM10 19h2v1h2v1h4v1h1v1h2v2h-3v4h-2v-3h-1v3h-2v-7h-2v-1h-1z" />
      <path className={accent} d="M14 20h4v2h-4zM13 22h5v3h-5z" />
      <Light d="M16 17h3v2h-1v1h-3v-2h1zM10 19h1v1h-1zM20 23h1v1h-1z" />
      <path className={blue} d="M14 15h4v1h2v1h-7v-1h1zM13 22h1v3h-1zM15 22h2v.5h-2zM13 27h2v1h-2zM16 27h2v1h-2z" />
      <path d="M17.5 17.5h.5v1h-.5zM15 28h.5v1H15zM18 28h1v1h-1z" />
      {/* Grandparent with a cane */}
      <path d="M25 10h3v1h2v4h-1v1h-4v-1h-1v-4h1zM25 17h5v2h1v1h1v1h2v1h1v7h-1v-6h-3v-1h-1v7h-2v-4h-2v4h-2v-5h-1v-5h1v-1h1z" />
      <path className={paper} d="M25 12h1v2h-1zM28 13h1v1h-1z" />
      <Light d="M26 12h4v3h-1v1h-3zM32 21h2v1h-2z" />
      <path className="fill-chart-4" d="M25 10h4v1h1v1h-4v3h-2v-4h1zM25 17h4v1h-4zM24 24h5v.5h-5z" />
      <path className={accent} d="M24 18h5v2h1v2h-1v2h-6v-5h1zM28 17h2v2h-2z" />
      <path className={blue} d="M24 18h2v4h3v1h-5zM28 19h.5v1H28zM28 21h.5v1H28z" />
      <path d="M26 13h4v.5h-4zM28 13.5h1v.5h-1zM26 15h2v.5h-2zM26 28h1v1h-1zM30 28h1v1h-1z" />
      {/* Parent and pram */}
      <path d="M38 8h4v1h1v4h-1v1h-4v-1h-1V9h1zM37 10h-2v3h-1v2h2v-2h1zM38 15h4v2h1v1h2v2h-4v-1h-1v1h1v2h1v2h1v1h-1v4h-2v-4h-2v4h-2v-4h-1v-3h1v-2h1v-4h1z" />
      <Light d="M39 11h4v2h-1v1h-3zM40 14h1v2h-1zM44 18h1v1h-1z" />
      <path d="M41.5 11h.5v1h-.5zM37 14h2v2h-2z" />
      <path className={accent} d="M38 15h2v2h2v2h-2v1h1v2h1v2h-6v-2h1v-3h1z" />
      <path className={blue} d="M38 15h1v5h-1v2h-1v2h-1v-2h1v-3h1zM36 10h1v2h-1zM38 9h3v.5h-3z" />
      <g>
        <path d="M44 18h2v1h1v2h12v2h-1v2h-2v1h-8v-1h-1v-1h-1v-4h-2zM47 26h3v3h-3zM55 26h3v3h-3z" />
        <path className={accent} d="M51 15h4v1h2v1h1v2h1v2h-8zM47 22h12v1H47z" />
        <path className={paper} d="M48 27h1v1h-1zM56 27h1v1h-1z" />
        <path className={blue} d="M51 15h3v1h1v1h1v2h1v2h-6zM47 22h9v.5h-9zM48 23h3v1h-3z" />
        <Light d="M48 20h2v1h-2z" />
        <path className={paper} d="M51 16h1v4h-1zM52 20h1v1h-1z" />
      </g>
      <Street />
    </>
  )
}

export function Commute() {
  return (
    <>
      <Skyline />
      <g transform="translate(-4 0)">
        <Birds />
      </g>
      <Tree x={1} />
      <path d="M8 11h12v2h-1v16h-1V13h-8v16H9V13H8zM11 23h6v1h-1v5h-1v-5h-3v5h-1zM21 4h9v9h-9zM25 13h1v16h-1z" />
      <path className={paper} d="M23 6h5v4h-5zM23 11h1v1h-1zM27 11h1v1h-1z" />
      <path className={accent} d="M21 4h9v9h-9zM8 11h12v1H8z" />
      <path className={blue} d="M21 4h9v1h-9zM21 5h1v8h-1zM10 13h8v1h-8z" />
      <path className="fill-accent-foreground" d="M23 6h5v5h-5zM22 8h1v2h-1zM28 8h1v2h-1z" />
      <path className={accent} d="M24 7h3v2h-3zM23 11h1v1h-1zM27 11h1v1h-1z" />
      <path className="fill-choropleth-2/60" d="M10 14h8v9h-8z" />
      <path className="fill-background/80" d="M11 17h1v5h-1zM12 15h1v2h-1zM14 16h3v4h-3z" />
      <g data-motion="bus">
        <path d="M21 15h1v-1h3v-1h10v1h9v-1h8v1h6v1h1v2h1v9h-1v1H21z" />
        <path className={accent} d="M21 15h37v1H21zM21 22h39v4H21z" />
        <path className={blue} d="M22 14h36v1H22zM21 22h39v1H21zM22 23h2v2h-2z" />
        <path className={paper} d="M23 17h4v4h-4zM28 17h4v4h-4zM33 17h4v4h-4zM38 17h4v4h-4zM43 17h4v4h-4zM56 17h2v4h-2zM58 24h2v1h-2z" />
        <path d="M25 25h1v-1h4v1h1v3h-1v1h-4v-1h-1zM43 25h1v-1h4v1h1v3h-1v1h-4v-1h-1zM49 17h6v10h-6z" />
        <path className={paper} d="M27 26h2v1h-2zM45 26h2v1h-2zM50 17h4v9h-4z" />
        <path className="fill-choropleth-2" d="M23 17h4v2h-4zM28 17h4v2h-4zM33 17h4v2h-4zM38 17h4v2h-4zM43 17h4v2h-4zM56 17h2v2h-2z" />
        <path d="M24 19h1v1h1v1h-2zM29 19h1v1h1v1h-2zM35 19h1v2h-2v-1h1zM44 19h1v1h1v1h-2zM56 19h1v2h-1z" />
        <Light d="M21 24h1v1h-1zM58 24h2v1h-2zM37 24h2v1h-2z" />
        <path data-motion="doors" d="M51 17h2v5h1v4h-4v-4h1z" />
      </g>
      <Street />
    </>
  )
}
