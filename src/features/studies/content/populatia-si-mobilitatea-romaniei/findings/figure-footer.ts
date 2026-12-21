import { createContext, type ReactNode } from 'react'

// A host can place its own links alongside the data toggle. Standalone figures keep the native disclosure.
export const FigureFooter = createContext<{
  readonly related: ReactNode
  readonly links: (table: ReactNode) => ReactNode
} | null>(null)
