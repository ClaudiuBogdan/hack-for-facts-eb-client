/** Small silhouettes identify the place of residence. Only the length
 * of the band underneath encodes a quantity. */
export function Settlement({ rural }: { readonly rural: boolean }) {
  return (
    <svg viewBox="0 0 124 64" className="w-12 shrink-0 @xs/figure:w-20 @xl/figure:w-28 @3xl/figure:w-36" fill="currentColor">
      {rural ? (
        <>
          <path opacity=".2" d="M1 43Q38 6 80 38T123 37V62H1Z" />
          <path opacity=".45" d="M1 50Q28 54 68 33T123 32V62H1Z" />
          <path d="M16 62V40H5L17 9L29 40H19V62M31 62V40L49 25L67 40V62M76 62V46L89 34L102 46V62M110 62V42H103L112 22L121 42H114V62" />
          <path className="fill-background" d="M37 45h7v7h-7zM52 45h8v17h-8zM82 49h6v6h-6zM93 49h5v13h-5z" />
        </>
      ) : (
        <>
          <path opacity=".35" d="M2 62V26H22V62M42 62V2H68V62M79 62V16H99V62" />
          <path d="M12 62V39H31V12H53V62M60 62V31H87V62M94 62V22H103V15H113V22H121V62" />
          <path
            className="stroke-background"
            fill="none"
            strokeWidth="4"
            strokeDasharray="4 4"
            d="M37 19H49M37 27H49M37 35H49M19 45H50M19 53H50M66 38H82M66 46H82M66 54H82M101 29H117M101 37H117M101 45H117M101 53H117"
          />
        </>
      )}
      <path d="M0 61H124V64H0Z" />
    </svg>
  )
}
