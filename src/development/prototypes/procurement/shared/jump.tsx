import type { ReactNode } from 'react'

/** A figure's way to the band of the page that explains it (`HubFact['link']`). */
export const jump = (id: string) =>
  function BandLink(label: ReactNode, className: string) {
    return (
      <a href={`#${id}`} className={className}>
        {label}
      </a>
    )
  }
