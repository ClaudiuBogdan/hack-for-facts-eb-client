// Tiny scenes use the same palette as the fox's valley.
export function PlaceIcon({ kind }: { readonly kind: string }) {
  const country = kind === 'Toată țara'
  const hills = kind === 'Județ' || country
  const village = kind === 'comună'
  return (
    <svg viewBox="0 0 24 24" aria-hidden shapeRendering="crispEdges" className="size-10 shrink-0 rounded-lg ring-1 ring-black/10">
      <path fill={hills ? '#a2e3ff' : village ? '#fff0c1' : '#cfeaff'} d="M0 0h24v24H0z" />
      <path fill="#fff" d="M1 7h2V5h4v1h2v1h2v1H1zm15-3h2V3h3v1h2v1h-7z" />
      <path fill="#72ae55" d="M0 17h24v7H0z" />
      <path fill="#288069" d="M0 21h7v-1h8v1h9v3H0z" />
      {hills ? (
        <>
          <path fill="#477cbd" d="M0 16h2v-3h2v-2h2V9h3V7h3v3h3v3h3v3h4v2H0z" />
          <path fill="#fff" d="M6 11V9h3V7h3v3h3v2h-4v-2H9v2H6z" />
          <path fill="#17596a" d="M10 19v-2h3v-2h3v-2h4v-2h4v7h-5v1zM2 20v-3h1v-3h2v3h1v3z" />
          {country && (
            <>
              <path fill="#1e2245" d="M12 3h1v17h-1z" />
              <path fill="#1444a5" d="M13 3h3v6h-3z" />
              <path fill="#ffdb28" d="M16 3h3v6h-3z" />
              <path fill="#ed4534" d="M19 3h3v6h-3z" />
            </>
          )}
        </>
      ) : village ? (
        <>
          <path fill="#176452" d="M16 19v-4h1v-4h1V8h2v3h1v4h1v4z" />
          <path fill="#69352c" d="M3 19v-8h2V9h2V7h4v2h2v2h2v8z" />
          <path fill="#fff8e4" d="M4 13h10v6H4z" />
          <path fill="#f46229" d="M2 12h2v-2h2V8h2V6h2v2h2v2h2v2h2v1H2z" />
          <path fill="#293354" d="M6 15h2v2H6zm4 0h3v4h-3z" />
        </>
      ) : (
        <>
          <path fill="#21458b" d="M2 19V9h6V5h8v7h6v7z" />
          <path fill="#538ad3" d="M2 10h6v9H2zm12 2h7v7h-7z" />
          <path fill="#fff2b0" d="M4 12h2v2H4zm0 4h2v2H4zm6-9h2v2h-2zm0 4h2v2h-2zm0 4h2v2h-2zm6-1h3v2h-3z" />
          {kind === 'Teritoriu metropolitan' && <path fill="#ee5d1f" d="M1 17h2v-2h3v2h2v3H1z" />}
        </>
      )}
    </svg>
  )
}
