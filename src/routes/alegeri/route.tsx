import { createFileRoute } from '@tanstack/react-router'
import { assertFeatureEnabled } from '@/config/feature-flags'
import { keepLanguage } from '@/lib/keep-language'

/**
 * The elections pages' layout: no frame of its own, only the gate and the language. While the
 * area is off in a build (`src/config/feature-flags.ts`), every page under
 * `/alegeri` answers 404.
 *
 * A link to an elections page keeps the reader's language (`keepLanguage`) without saying so;
 * one that names a language, as the language switch does, is left as it is.
 */
export const Route = createFileRoute('/alegeri')({
  beforeLoad: () => assertFeatureEnabled('elections'),
  search: {
    middlewares: [
      ({ search, next }) => {
        const result = next(search)
        return 'lang' in result ? result : { ...result, ...keepLanguage(search) }
      },
    ],
  },
})
