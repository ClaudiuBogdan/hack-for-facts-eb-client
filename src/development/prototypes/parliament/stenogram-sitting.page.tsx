import { useState } from 'react'
import { plural, t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { ListTree } from 'lucide-react'
import { RuledFrame } from '@/components/landing-skin/ruled-frame'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { ParliamentStenogramFilterNotice } from '@/features/parliament/components/parliament-stenogram-filter-notice'
import { ParliamentStenogramScrollTop } from '@/features/parliament/components/parliament-stenogram-scroll-top'
import { HubSectionHead } from '@/features/statistics/components/hub/hub-chrome'
import { cn } from '@/lib/utils'
import { SittingDocument } from './stenogram-sitting.document'
import { SittingFailure, SittingFigures, SittingFoot, SittingHead, SittingPending } from './stenogram-sitting.head'
import { SITTING_READING_ID, SITTING_TOP_ID, useSittingModel, type SittingModel } from './stenogram-sitting.model'
import { AgendaBlock, MomentsBlock, MomentsStrip, VotesBlock, WhoSpokePanel } from './stenogram-sitting.panels'

/**
 * The sitting page, two ways (owner, 10 Dec 2026: "Improve also the stenogram page design"). Both read the same data
 * and keep every function of today's page; they differ in what leads.
 *
 *   a   summary first: the head says what the sitting was and carries the day's agenda and votes; beside the
 *       transcript a sticky „Cine a vorbit" panel, which is also the speaker filter.
 *   b   a document with contents: a compact head, then a contents rail (course, agenda, votes, speakers) beside the
 *       transcript; on a phone the rail is a „Cuprins" sheet behind a sticky button.
 */

export type SittingVariant = 'a' | 'b'

/** The notices above the text: an unresolved link, and the excerpt notice while a filter is on. */
function ReadingNotices({ model }: { readonly model: SittingModel }) {
  return (
    <>
      {model.unresolvedInterventie ? (
        <p className="mb-4 border-l-2 border-foreground/60 bg-muted/40 px-4 py-3 text-sm text-foreground">
          <Trans>Nu am putut localiza intervenția din link în această stenogramă. Textul integral al ședinței este mai jos, neschimbat.</Trans>
        </p>
      ) : null}
      {model.filterActive ? (
        <ParliamentStenogramFilterNotice
          className="mb-4"
          selected={model.speakerSelection}
          visibleCount={model.visibleContributions}
          totalCount={model.totalContributions}
          linkedOutsideExcerpt={model.selectedHiddenByFilter}
          onClear={model.clearSpeakers}
        />
      ) : null}
    </>
  )
}

/** The text. `titled`: a band head above already names it; otherwise its h2 is for screen readers only. */
function Reading({ model, titled }: { readonly model: SittingModel; readonly titled: boolean }) {
  if (!model.session) return null
  return (
    <section id={SITTING_READING_ID} tabIndex={-1} aria-label={t`Textul ședinței`} className="min-w-0 focus:outline-none">
      {titled ? null : <h2 className="sr-only">{t`Stenograma`}</h2>}
      <SittingDocument segments={model.visibleSegments} session={model.session} speakerByName={model.speakerByName} selectedPosition={model.selectedPosition} onPick={model.pickContribution} />
      <div className="mt-6 flex print:hidden">
        <ParliamentStenogramScrollTop targetId={SITTING_TOP_ID} className="sm:w-auto" />
      </div>
    </section>
  )
}

/** The head's right column in a: the day's agenda and votes, as the main page's head card. */
function DayCard({ model }: { readonly model: SittingModel }) {
  return (
    <div className="space-y-5 border bg-background p-5 shadow-sm print:hidden">
      <AgendaBlock model={model} onJump={model.jumpTo} limit={3} dense />
      <VotesBlock model={model} limit={3} />
    </div>
  )
}

function SummaryFirst({ model }: { readonly model: SittingModel }) {
  return (
    <>
      <SittingHead model={model} size="large" aside={<DayCard model={model} />} after={<MomentsStrip model={model} onJump={model.jumpTo} />}>
        <SittingFigures model={model} />
      </SittingHead>
      <section aria-labelledby="proto-sitting-text-title" className="border-b">
        <RuledFrame className="py-8 sm:py-10">
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_19rem] lg:gap-10 xl:grid-cols-[minmax(0,1fr)_21rem]">
            <div className="min-w-0">
              <HubSectionHead
                titleId="proto-sitting-text-title"
                title={t`Stenograma`}
                lede={model.filterActive ? undefined : t`Textul integral, în ordinea din stenograma oficială. Fiecare intervenție are linkul ei.`}
              />
              <div className="mt-6">
                <ReadingNotices model={model} />
                <Reading model={model} titled />
              </div>
            </div>
            <aside className="order-first border-y py-5 lg:order-none lg:sticky lg:top-4 lg:max-h-[calc(100dvh-2rem)] lg:self-start lg:overflow-y-auto lg:border-y-0 lg:border-l lg:py-0 lg:pl-6 print:hidden">
              <WhoSpokePanel model={model} mode="filter" onJump={model.jumpTo} idPrefix="proto-sitting-a-speakers" />
            </aside>
          </div>
        </RuledFrame>
      </section>
      <SittingFoot model={model} />
    </>
  )
}

/** The contents of b: the rail from `lg`, the sheet on a phone. */
function Contents({ model, onJump, idPrefix }: { readonly model: SittingModel; readonly onJump: (position: number) => void; readonly idPrefix: string }) {
  return (
    // Speakers first: the head already says the times, the chairs and the pauses, so the course closes the rail.
    <div className="space-y-7">
      <WhoSpokePanel model={model} mode="jump" onJump={onJump} idPrefix={idPrefix} />
      <AgendaBlock model={model} onJump={onJump} limit={6} />
      <VotesBlock model={model} limit={4} />
      <MomentsBlock model={model} onJump={onJump} />
    </div>
  )
}

function ContentsSheet({ model }: { readonly model: SittingModel }) {
  const [open, setOpen] = useState(false)
  // Close first, then jump: the sheet's scroll lock must be gone before the page can scroll to the block.
  const jumpAfterClose = (position: number) => {
    setOpen(false)
    window.setTimeout(() => model.jumpTo(position), 320)
  }
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger className="inline-flex min-h-11 items-center gap-2 rounded-sm border bg-background px-3 text-sm font-medium text-foreground">
        <ListTree aria-hidden="true" className="size-4" />
        {t`Cuprins`}
      </SheetTrigger>
      <SheetContent side="left" className="w-[88vw] overflow-y-auto p-5" onCloseAutoFocus={(event) => event.preventDefault()}>
        <SheetHeader className="pr-8 text-left">
          <SheetTitle>{t`Cuprinsul ședinței`}</SheetTitle>
          <SheetDescription>{t`Desfășurarea, ordinea de zi, voturile zilei și vorbitorii.`}</SheetDescription>
        </SheetHeader>
        <div className="mt-5">
          <Contents model={model} onJump={jumpAfterClose} idPrefix="proto-sitting-b-sheet-speakers" />
        </div>
      </SheetContent>
    </Sheet>
  )
}

function DocumentWithContents({ model }: { readonly model: SittingModel }) {
  return (
    <>
      <SittingHead model={model} size="compact" />
      <section className="border-b">
        <RuledFrame className="py-6 lg:py-8">
          {/* The rail precedes the text in source order: a keyboard reader skips it, as on today's page. */}
          <a
            href={`#${SITTING_READING_ID}`}
            onClick={(event) => {
              event.preventDefault()
              document.getElementById(SITTING_READING_ID)?.focus()
            }}
            className="sr-only focus:not-sr-only focus:mb-4 focus:inline-flex focus:min-h-11 focus:items-center focus:rounded-sm focus:border focus:bg-background focus:px-3 focus:text-sm focus:font-medium focus:text-foreground print:hidden"
          >
            {t`Sari la textul ședinței`}
          </a>
          <div className="grid grid-cols-1 lg:grid-cols-[17rem_minmax(0,1fr)] lg:gap-10 xl:grid-cols-[19rem_minmax(0,1fr)] xl:gap-14">
            <nav aria-label={t`Cuprinsul ședinței`} className="hidden lg:sticky lg:top-4 lg:block lg:max-h-[calc(100dvh-2rem)] lg:self-start lg:overflow-y-auto lg:pr-2 print:hidden">
              <Contents model={model} onJump={model.jumpTo} idPrefix="proto-sitting-b-speakers" />
            </nav>
            <div className="min-w-0">
              <div className="sticky top-0 z-20 -mx-5 mb-4 flex items-center justify-between gap-3 border-b bg-background/95 px-5 py-2 backdrop-blur sm:-mx-8 sm:px-8 lg:hidden print:hidden">
                <ContentsSheet model={model} />
                <span className="min-w-0 truncate text-right text-xs text-muted-foreground">
                  {plural(model.speakers.length, { one: '# vorbitor', few: '# vorbitori', other: '# de vorbitori' })} ·{' '}
                  {plural(model.totalContributions, { one: '# intervenție', few: '# intervenții', other: '# de intervenții' })}
                </span>
              </div>
              <ReadingNotices model={model} />
              <Reading model={model} titled={false} />
            </div>
          </div>
        </RuledFrame>
      </section>
      <SittingFoot model={model} />
    </>
  )
}

export function StenogramSittingPage({ variant }: { readonly variant: SittingVariant }) {
  const model = useSittingModel()
  const ready = model.transcript.data && model.session
  return (
    // The page fills the screen at least (owner, 9 Dec 2026): a short state never leaves the footer mid-screen.
    <div className={cn('relative flex min-h-dvh w-full flex-col overflow-x-clip bg-background', "[font-feature-settings:'ss03']")} data-proto-root>
      {model.transcript.isPending && !model.transcript.isError ? (
        <SittingPending />
      ) : !ready ? (
        <SittingFailure model={model} />
      ) : variant === 'a' ? (
        <SummaryFirst model={model} />
      ) : (
        <DocumentWithContents model={model} />
      )}
    </div>
  )
}
