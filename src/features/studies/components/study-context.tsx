import type { ReactNode } from 'react'
import { StudyContext, type StudyContextValue } from './use-study'

export function StudyProvider({ value, children }: { readonly value: StudyContextValue; readonly children: ReactNode }) {
  return <StudyContext value={value}>{children}</StudyContext>
}
