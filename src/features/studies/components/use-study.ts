import { createContext, use } from 'react'
import type { StudyClaim, StudyLocale, StudyMeta, StudySource } from '../registry/study-types'

export interface StudyContextValue {
  readonly study: StudyMeta
  readonly claims: readonly StudyClaim[]
  readonly sources: readonly StudySource[]
  /** The language the study's own text is shown in (Romanian when untranslated). */
  readonly locale: StudyLocale
}

export const StudyContext = createContext<StudyContextValue | null>(null)

export function useStudy(): StudyContextValue {
  const value = use(StudyContext)
  if (!value) throw new Error('useStudy outside a StudyProvider')
  return value
}

export function findClaim(claims: readonly StudyClaim[], id: string): StudyClaim {
  const claim = claims.find((candidate) => candidate.id === id)
  if (!claim) throw new Error(`Unknown study claim: ${id}`)
  return claim
}
