import type { ReactNode } from 'react'

type LinkProps = {
  readonly children: ReactNode
  readonly to: string
  readonly params?: Record<string, string>
  readonly search?: unknown
  readonly className?: string
}

export function MockElectionsLink({
  children,
  to,
  params,
  search,
  className,
}: LinkProps) {
  let href = to
  if (params !== undefined) {
    for (const [key, value] of Object.entries(params)) {
      href = href.replace(`$${key}`, value)
    }
  }

  return (
    <a href={href} className={className} data-testid={`link-${href}`} data-search={typeof search === 'object' ? JSON.stringify(search) : undefined}>
      {children}
    </a>
  )
}
