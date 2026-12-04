import { z } from 'zod'
import faqContentFile from './challenge-entity-faq-content.json'
import type { ChallengeLocale } from '../../types'

export type ChallengeEntityFaqSource = {
  readonly label: string
  readonly href: string
}

export type ChallengeEntityFaqItem = {
  readonly id: string
  readonly question: string
  readonly answerParagraphs: readonly string[]
  readonly requiresInflationAdjusted?: boolean
  /** Where the answer's claim can be checked; rendered as a link under the paragraphs. */
  readonly source?: ChallengeEntityFaqSource
}

export type ChallengeEntityFaqContent = {
  readonly title: string
  readonly description?: string
  readonly items: readonly ChallengeEntityFaqItem[]
}

/** A page on this site ("/ins/seturi/POP107D"); "//host" would leave it. */
const SITE_PATH = z.string().regex(/^\/(?!\/)/)

/** A source on this site opens in the same tab; an outside one in a new tab. */
export const isSiteSource = (href: string): boolean => /^\/(?!\/)/.test(href)

const ChallengeEntityFaqItemSchema = z.object({
  id: z.string().min(1),
  question: z.string().min(1),
  answerParagraphs: z.array(z.string().min(1)).min(1),
  requiresInflationAdjusted: z.boolean().optional(),
  source: z
    .object({
      label: z.string().min(1),
      href: z.union([z.string().url(), SITE_PATH]),
    })
    .optional(),
})

const ChallengeEntityFaqContentSchema = z.object({
  title: z.string().min(1),
  description: z.string().min(1).optional(),
  items: z.array(ChallengeEntityFaqItemSchema),
})

const ChallengeEntityFaqFileSchema = z.object({
  ro: ChallengeEntityFaqContentSchema,
  en: ChallengeEntityFaqContentSchema,
})

const FALLBACK_FAQ_CONTENT: Record<ChallengeLocale, ChallengeEntityFaqContent> = {
  ro: {
    title: 'Întrebări frecvente',
    description: 'Nu am putut încărca întrebările frecvente momentan.',
    items: [],
  },
  en: {
    title: 'Frequently asked questions',
    description: 'We could not load the frequently asked questions right now.',
    items: [],
  },
}

export function parseChallengeEntityFaqContent(
  rawContent: unknown,
  locale: ChallengeLocale,
  options: {
    readonly inflationAdjusted: boolean
  },
): ChallengeEntityFaqContent {
  const parsedContent = ChallengeEntityFaqFileSchema.safeParse(rawContent)

  if (!parsedContent.success) {
    return FALLBACK_FAQ_CONTENT[locale]
  }

  const localizedContent = parsedContent.data[locale]

  return {
    ...localizedContent,
    items: localizedContent.items.filter(
      (item) =>
        !item.requiresInflationAdjusted || options.inflationAdjusted,
    ),
  }
}

export function getChallengeEntityFaqContent(
  locale: ChallengeLocale,
  options: {
    readonly inflationAdjusted: boolean
  },
): ChallengeEntityFaqContent {
  return parseChallengeEntityFaqContent(faqContentFile, locale, options)
}
