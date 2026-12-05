import type { ReactNode } from 'react'
import { plural, t } from '@lingui/core/macro'

import { EntitySearchInput } from '@/components/entities/EntitySearch'
import { Button } from '@/components/ui/button'
import { CHALLENGE_ENTITY_HERO_FRAME_CLASS_NAME } from '@/features/challenges/components/analysis/challenge-entity-analysis-frames'
import { cn } from '@/lib/utils'
import { MAX_GROUP_MEMBERS } from '../lib/group-address'

const MESSAGE_TITLE_CLASS_NAME = 'text-balance break-words text-[2.25rem] font-extrabold leading-[0.96] tracking-[-0.04em] text-foreground lg:text-5xl'

/** The codes that are no public institution we know, left out of every sum; nothing when there are none. */
export function GroupLeftOutNotice({ unknownCuis }: { readonly unknownCuis: readonly string[] }) {
  if (unknownCuis.length === 0) return null
  const codes = unknownCuis.join(', ')
  const count = unknownCuis.length
  return (
    <p role="status" className="break-words rounded-[20px] border border-border/60 px-4 py-3 text-sm text-muted-foreground">
      {plural(count, {
        one: `# cod nu este o instituție publică cunoscută și a fost lăsat deoparte: ${codes}`,
        few: `# coduri nu sunt instituții publice cunoscute și au fost lăsate deoparte: ${codes}`,
        other: `# de coduri nu sunt instituții publice cunoscute și au fost lăsate deoparte: ${codes}`,
      })}
    </p>
  )
}

/** A page that sums nothing: the page's title, then why. */
function GroupMessagePage({ title, message, children }: { readonly title: string; readonly message: string; readonly children?: ReactNode }) {
  return (
    <section className={CHALLENGE_ENTITY_HERO_FRAME_CLASS_NAME}>
      <div className="space-y-4">
        <h1 className={MESSAGE_TITLE_CLASS_NAME}>{title}</h1>
        <p className="text-sm leading-6 text-muted-foreground">{message}</p>
        {children}
      </div>
    </section>
  )
}

/** More codes than a group may have: nothing was read, so no partial sum is shown. */
export function GroupTooManyMessage({ title, count }: { readonly title: string; readonly count: number }) {
  const max = MAX_GROUP_MEMBERS
  return <GroupMessagePage title={title} message={t`Un grup poate avea cel mult ${max} de instituții. Adresa are ${count}.`} />
}

/** Fewer than two public institutions: the codes left out, and the search to find institutions. */
export function GroupTooFewMessage({ title, unknownCuis }: { readonly title: string; readonly unknownCuis: readonly string[] }) {
  return (
    <GroupMessagePage title={title} message={t`Un grup are nevoie de cel puțin două instituții publice.`}>
      <GroupLeftOutNotice unknownCuis={unknownCuis} />
      <EntitySearchInput />
    </GroupMessagePage>
  )
}

/** A section that did not read: said in words, with a retry; the other sections stay. */
export function GroupSectionError({ text, onRetry, className }: { readonly text: string; readonly onRetry: () => void; readonly className?: string }) {
  return (
    <div role="status" className={cn('rounded-[24px] border border-dashed border-border/60 bg-muted/20 px-5 py-6', className)}>
      <p className="text-sm text-muted-foreground">{text}</p>
      <Button type="button" variant="outline" size="sm" className="mt-4 rounded-full" onClick={onRetry}>
        {t`Încearcă din nou`}
      </Button>
    </div>
  )
}
