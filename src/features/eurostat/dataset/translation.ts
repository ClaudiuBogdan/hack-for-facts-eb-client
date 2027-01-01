import { z } from 'zod'
import { RELEASE_ID } from '../explorer/release'

/** One independently published translation of the selected catalogue. */
export const translationSchema = z
  .object({
    title: z.string().min(1),
    paths: z.array(z.string()).readonly(),
    description: z.string().nullable(),
    digest: z.string().regex(RELEASE_ID),
  })
  .nullish()

export interface TranslationMetadata {
  readonly unofficialRo?: z.infer<typeof translationSchema>
}
