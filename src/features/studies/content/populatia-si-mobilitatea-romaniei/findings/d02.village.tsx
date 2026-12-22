import { useId } from 'react'

/** One continuous village. The same artwork is printed twice, in two inks.
 * Only the length along the baseline encodes residents. Buildings are illustrative.
 */
function House() {
  return (
    <g>
      <path d="M3 0v-29l20-19h46l14 20V0Z" className="fill-background" />
      <path d="M42 0v-28h41V0Z" opacity=".19" />
      <path d="M20-49h52l15 22H40Zm42-4h7v11h-7Z" />
      <path d="M0-26l22-22 20 21" fill="none" stroke="currentColor" strokeWidth="4" />
      <path d="M13-22h17v14H13ZM48-21h9V0h-9Zm16 1h12v10H64Z" />
      <path d="M21-23v16m-9-9h19m39-6v13" className="stroke-background" strokeWidth="1.5" />
      <path d="M3-4h39v4H3Zm16-27 3-5 3 5Z" />
    </g>
  )
}

function Tree() {
  return (
    <g>
      <path d="M0-9c-10-1-15-13-10-24-3-9 4-28 10-29 6 1 11 15 10 26 6 14 2 25-10 27Z" />
      <path d="M0-5v-37m0 21-6-10m6 3 5-9" fill="none" className="stroke-background" opacity=".6" strokeWidth="1.5" />
      <path d="M-2-10h4V0h-4Z" />
    </g>
  )
}

function Church() {
  return (
    <g transform="translate(618 183)">
      <path d="M0 0v-69h24v30h55V0Z" className="fill-background" />
      <path d="M-5-66 3-79l9-35 9 35 8 13Zm29 22h45l17 20H24Zm-20 1v-12a3 3 0 0 1 6 0v12Zm10 0v-12a3 3 0 0 1 6 0v12ZM7 0v-15a5 5 0 0 1 10 0V0Z" />
      <path d="M12-108v-15m-4 5h8" stroke="currentColor" strokeWidth="2" />
      <path d="M24-24h53V0H24Z" opacity=".18" />
      <path d="M34-6v-10a3 3 0 0 1 6 0v10Zm15 0v-10a3 3 0 0 1 6 0v10Zm15 0v-10a3 3 0 0 1 6 0v10Z" />
    </g>
  )
}

function Horizon({ windows }: { readonly windows: string }) {
  return (
    <>
      <circle cx="356" cy="68" r="44" opacity=".16" />
      <path d="M0 112Q98 52 230 96T440 91Q500 65 586 99Q694 125 770 83T1000 67V190H0Z" opacity=".12" />
      <path d="M0 131Q74 102 177 120T410 119Q505 88 653 128Q802 155 1000 90V190H0Z" opacity=".18" />
      <path d="M378 138Q487 104 598 137T822 137T1000 122V200H378Z" opacity=".24" />
      <g opacity=".62">
        {[[0, 100, 46], [51, 65, 50], [109, 91, 33], [148, 42, 43], [197, 80, 52], [253, 113, 42], [305, 125, 29]].map(([x, y, width]) => (
          <g key={x} transform={`translate(${x} ${y})`}>
            <rect width={width} height="119" />
            <rect width={width} height="119" fill={`url(#${windows})`} />
            <path d="M5 0v-5h12v5" />
            <path d="M0 0h6v119H0Z" className="fill-background" opacity=".4" />
          </g>
        ))}
      </g>
    </>
  )
}

export function Village() {
  const id = useId()
  const house = `${id}-house`
  const tree = `${id}-tree`
  const windows = `${id}-windows`
  return (
    <g fill="currentColor">
      <defs>
        <pattern id={windows} width="12" height="13" patternUnits="userSpaceOnUse">
          <path d="M3 4h6v5H3Z" className="fill-background" />
        </pattern>
        <g id={house}><House /></g>
        <g id={tree}><Tree /></g>
      </defs>
      <Horizon windows={windows} />
      <path d="M0 149Q102 118 214 149T404 150Q520 120 610 157T839 156Q922 128 1000 151V220H0Z" className="fill-background" />
      <path d="M0 149Q102 118 214 149T404 150Q520 120 610 157T839 156Q922 128 1000 151V220H0Z" opacity=".48" />
      <g opacity=".8">
        {[20, 42, 116, 218, 241, 391, 408, 526, 548, 596, 730, 748, 902, 969].map((x, i) => (
          <use key={x} href={`#${tree}`} transform={`translate(${x} 165) scale(${0.75 + (i % 3) * 0.21})`} />
        ))}
      </g>
      <Church />
      {[55, 163, 280, 361, 489, 770, 864].map((x, i) => (
        <use key={x} href={`#${house}`} transform={`translate(${x} ${172 + (i % 2) * 7}) scale(.78)`} />
      ))}
      <path d="M0 166Q112 136 276 180T586 178Q689 160 800 173T1000 164V220H0Z" className="fill-background" />
      <path d="M0 166Q112 136 276 180T586 178Q689 160 800 173T1000 164V220H0Z" opacity=".22" />
      <path d="M0 190Q219 173 340 206T663 205T1000 194V220H0Z" opacity=".36" />
      <path d="M0 195h1000" stroke="currentColor" strokeWidth="14" strokeDasharray="3 5" />
      <path d="M0 192h1000m-1000 7h1000" stroke="currentColor" strokeWidth="2" />
      {[-40, 100, 226, 342, 495, 683, 825, 951].map((x, i) => (
        <use key={x} href={`#${house}`} transform={`translate(${x} 207) scale(${1 + (i % 3) * 0.13})`} />
      ))}
      {[72, 196, 212, 448, 587, 663, 803, 932].map((x, i) => (
        <use key={x} href={`#${tree}`} transform={`translate(${x} 210) scale(${1 + (i % 3) * 0.3})`} />
      ))}
      <path d="M0 204q68 6 127 1t154 2 157-1 178 0 169 0 215-3v17H0Z" />
    </g>
  )
}
