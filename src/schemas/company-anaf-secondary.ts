import { z } from 'zod'

const edition = z.object({
  effectiveDate: z.string().date(),
  taxpayerClass: z.enum(['LARGE', 'MEDIUM']),
})

const cui = z.string().regex(/^[1-9]\d{1,9}$/u)
const link = z.object({
  branchCui: cui,
  parentCui: cui,
  edition,
  pdf: z.object({
    sourceUrl: z.string().url().refine((value) => {
      const url = new URL(value)
      return url.protocol === 'https:' && /(^|\.)anaf\.ro$/iu.test(url.hostname)
    }),
    page: z.number().int().positive(),
  }),
})

export const anafSecondarySchema = z.object({
  companyAnafSecondaryLinks: z.object({
    availableEditions: z.array(edition),
    selectedEditions: z.array(edition),
    asSecondary: z.array(link),
    asCentral: z.object({
      edges: z.array(z.object({ node: link })),
      visibleObservationCount: z.number().int().nonnegative(),
      pageInfo: z.object({ hasNextPage: z.boolean(), endCursor: z.string().min(1).nullable() }),
    }),
  }),
})

export type AnafLink = z.infer<typeof link>
export type AnafEdition = z.infer<typeof edition>
