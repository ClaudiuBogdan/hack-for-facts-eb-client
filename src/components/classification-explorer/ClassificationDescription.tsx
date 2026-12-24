import { useMemo } from 'react'
import { Trans } from '@lingui/react/macro'
import { keepLanguage } from '@/lib/keep-language'
import type { ClassificationType } from '@/types/classification-explorer'
import { Link } from '@tanstack/react-router'
import ReactMarkdown, { type Components } from 'react-markdown'
import remarkGfm from 'remark-gfm'
import {
  DISALLOWED_ELEMENTS,
  isSafeExternalHref,
  resolveClassificationHref,
} from './classification-utils'
import { useClassificationDescription } from './useClassificationDescription'

type ClassificationDescriptionProps = {
  readonly type: ClassificationType
  readonly code: string
}

export function ClassificationDescription({ type, code }: ClassificationDescriptionProps) {
  const { data, isLoading } = useClassificationDescription(type, code)
  // One link component per list: a new one on every render would replace each link of the text.
  const components = useMemo((): Components => ({
    a: ({ href, children }) => {
      const internalHref = resolveClassificationHref(href, type)
      if (internalHref) {
        return <Link to={internalHref as string} search={keepLanguage as never}>{children}</Link>
      }

      if (!isSafeExternalHref(href)) {
        return <span>{children}</span>
      }
      return (
        <a href={href} target="_blank" rel="noopener noreferrer">
          {children}
        </a>
      )
    },
  }), [type])

  if (isLoading) return (
    <p className="text-sm text-muted-foreground italic">
      <Trans>Loading...</Trans>
    </p>
  )

  // A code without a text is its number, its name and its place among the codes.
  if (!data || data.trim().length === 0) return null

  return (
    <div className="prose prose-sm max-w-none dark:prose-invert">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        disallowedElements={DISALLOWED_ELEMENTS}
        components={components}
      >
        {data}
      </ReactMarkdown>
    </div>
  )
}
