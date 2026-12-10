import { MainPage, type BarPlacement } from './main-page.page'
import { RecordPage, SectionPage } from './navigation.pages'
import { ProtoSwitch, realAddress, useNavState } from './navigation.state'

/**
 * The combination the owner chose on 9 December 2026, end to end: the section bar on the main page and on the six
 * lists, the one-line way back on a record page, in the front-door look. The lists and the record page are the
 * ones of the navigation prototype (`navigation.pages.tsx`), in that combination.
 */
export function ChosenModel({ bar }: { readonly bar: BarPlacement }) {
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
      {state.screen === 'principal' ? (
        <MainPage bar={bar} />
      ) : state.screen === 'sectiune' ? (
        <SectionPage model="b" look="hub" section={state.section} />
      ) : (
        <RecordPage model="a" look="hub" vote={state.vote} />
      )}
    </div>
  )
}
