import { skipToken, useQuery } from '@tanstack/react-query'
import {
  servedClassificationChaptersKey,
  servedClassificationCodeKey,
  type ServedClassificationChapters,
  type ServedClassificationCode,
} from '@/lib/classification-served'
import type { ClassificationNode, ClassificationType } from '@/types/classification-explorer'

/** What the server drew this page from, when it drew it: one code's place. Never read in the browser. */
export function useServedClassificationCode(type: ClassificationType, code: string | undefined): ServedClassificationCode | undefined {
  return useQuery<ServedClassificationCode>({ queryKey: servedClassificationCodeKey(type, code ?? ''), queryFn: skipToken }).data
}

const asChapter = ({ code, name }: ServedClassificationChapters[number]): ClassificationNode => ({ code, name, level: 'chapter', children: [], hasChildren: false })

/** The same for a list page: its chapters. */
export function useServedClassificationChapters(type: ClassificationType): readonly ClassificationNode[] | undefined {
  return useQuery({ queryKey: servedClassificationChaptersKey(type), queryFn: skipToken, select: selectChapters }).data
}
function selectChapters(chapters: ServedClassificationChapters): readonly ClassificationNode[] {
  return chapters.map(asChapter)
}
