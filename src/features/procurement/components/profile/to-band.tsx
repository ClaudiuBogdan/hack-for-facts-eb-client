import type { ReactNode } from 'react'

/** A figure's way to the band of its page that explains it (`HubFact['link']`). */
export const toBand = (id: string) =>
  function BandLink(label: ReactNode, className: string) {
    return (
      <a href={`#${id}`} className={className}>
        {label}
      </a>
    )
  }
