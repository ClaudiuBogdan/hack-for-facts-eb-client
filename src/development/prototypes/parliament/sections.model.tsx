import { useEffect, useRef } from 'react'
import { RevealStyles, useRevealOnView } from '@/components/landing-skin/reveal'
import { RuledFrame } from '@/components/landing-skin/ruled-frame'
import { SmearFilters, countUpWithin, stopCounting } from '@/features/landing/components/count-up'
import { AgendaBand, Band, BillsBand, MembersBand } from './main-page.bands'
import { ChamberVotes, ParliamentSearchField } from './main-page.head'
import { SectionBar } from './navigation.elements'
import { KeptAsToday, RecordPage, VotesList } from './navigation.pages'
import { ProtoSwitch, realAddress, useNavState, type NavSection } from './navigation.state'
import { StableHead, type HeadMode } from './sections.head'

/**
 * Every Parliament section page as one layout: the head of constant height, the section bar, then the section's
 * working parts (search, filters, lists, bands). A vote page keeps the one-line way back and has neither.
 */

/** "Prezentare": the search, the latest votes of each chamber, then the bands of the main page. */
function OverviewBody() {
  return (
    <>
      <section aria-label="Căutare în Parlament" className="border-b">
        <RuledFrame className="py-6 sm:py-8">
          {/* On a phone the focused field brings itself to the top, where the bar is pinned: it stops below it. */}
          <ParliamentSearchField className="max-w-2xl scroll-mt-16" />
        </RuledFrame>
      </section>
      <Band id="voturi" title="Voturi" lede="Ultimele voturi din plenul fiecărei camere, cu numărul de voturi pentru și împotrivă." more="Toate voturile">
        <div className="grid grid-cols-1 gap-8 sm:grid-cols-2">
          <ChamberVotes chamber="camera" idPrefix="proto-sections-votes" />
          <ChamberVotes chamber="senat" idPrefix="proto-sections-votes" />
        </div>
      </Band>
      <BillsBand />
      <MembersBand />
      <AgendaBand />
    </>
  )
}

/** A list: under the common head it carries its own title as the page's `h1`; under its own head, only its parts. */
function ListBody({ mode, section }: { readonly mode: HeadMode; readonly section: NavSection }) {
  return (
    <RuledFrame className="min-h-[60vh] py-8 sm:py-10">
      {mode === 'common' ? (
        <>
          <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">{section.title}</h1>
          <p className="mt-2 max-w-[70ch] text-base leading-relaxed text-muted-foreground">{section.description}</p>
        </>
      ) : (
        // The head carries the sentence from `sm`; on a phone it is said here, under the bar.
        <p className="max-w-[70ch] text-base leading-relaxed text-muted-foreground sm:hidden">{section.description}</p>
      )}
      <div className={mode === 'common' ? 'mt-6' : 'max-sm:mt-6'}>
        {section.id === 'voturi' ? (
          <VotesList look="hub" />
        ) : (
          <KeptAsToday look="hub" href={section.today}>
            Conținutul acestei secțiuni rămâne cel de azi; prototipul arată doar capul comun și schimbarea secțiunii.
          </KeptAsToday>
        )}
      </div>
    </RuledFrame>
  )
}

function Sections({ mode, section }: { readonly mode: HeadMode; readonly section: NavSection | undefined }) {
  const rootRef = useRef<HTMLDivElement>(null)
  useRevealOnView(rootRef, (block, delay) => countUpWithin(block, delay), true)
  useEffect(() => () => stopCounting(), [])

  // A tab change leaves the page where it is scrolled: above the bar nothing moves, because every head has the same
  // height. If the reader had scrolled past the head (the bar pinned), the new section opens at its own start,
  // right under the pinned bar, not somewhere down its list. Only after a click in the bar: Back restores as usual.
  const barStart = useRef<HTMLDivElement>(null)
  const cameFromBar = useRef(false)
  const sectionId = section?.id ?? 'principal'
  useEffect(() => {
    if (!cameFromBar.current) return
    cameFromBar.current = false
    const start = barStart.current
    if (!start) return
    const top = start.getBoundingClientRect().top + window.scrollY
    if (window.scrollY > top) window.scrollTo({ top, behavior: 'instant' })
  }, [sectionId])

  return (
    <div ref={rootRef} className="relative w-full overflow-x-clip bg-background [font-feature-settings:'ss03']">
      <RevealStyles />
      <SmearFilters />
      <StableHead mode={mode} section={section} latticeId={`proto-parlament-sections-${mode}`} />
      <div ref={barStart} />
      <SectionBar
        look="hub"
        current={section}
        keepScroll
        onNavigate={() => {
          cameFromBar.current = true
        }}
      />
      {section ? <ListBody mode={mode} section={section} /> : <OverviewBody />}
    </div>
  )
}

export function SectionsModel({ mode }: { readonly mode: HeadMode }) {
  const state = useNavState()
  return (
    <div className="min-w-0">
      {/* The prototype's own switch: not part of the design. One line that scrolls sideways on a phone. */}
      <aside aria-label="Prototype controls" className="border-b border-dashed bg-muted/40 px-4 py-1.5 text-xs text-muted-foreground sm:py-2">
        <div className="hide-scrollbar flex items-center gap-x-4 gap-y-2 overflow-x-auto whitespace-nowrap sm:flex-wrap sm:overflow-visible sm:whitespace-normal">
          <span className="hidden font-semibold uppercase tracking-wide sm:inline">Prototype controls</span>
          <span className="flex shrink-0 items-center gap-1.5">
            Screen
            <ProtoSwitch patch={{ ecran: undefined, sectiune: undefined, vot: undefined }} active={state.screen === 'principal'}>
              Main page
            </ProtoSwitch>
            <ProtoSwitch patch={{ ecran: 'sectiune', sectiune: 'voturi', vot: undefined }} active={state.screen === 'sectiune'}>
              A list
            </ProtoSwitch>
            <ProtoSwitch patch={{ ecran: 'vot', sectiune: 'voturi' }} active={state.screen === 'vot'}>
              One vote
            </ProtoSwitch>
          </span>
          <span className="shrink-0">
            Address on the real site: <code className="font-mono text-foreground">{realAddress(state)}</code>
          </span>
        </div>
      </aside>
      {state.screen === 'vot' ? <RecordPage model="a" look="hub" vote={state.vote} /> : <Sections mode={mode} section={state.screen === 'sectiune' ? state.section : undefined} />}
    </div>
  )
}
