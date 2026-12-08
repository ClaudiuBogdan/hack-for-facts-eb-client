import { MainPageHub } from './navigation.main-hub'
import { MainPageSkin } from './navigation.main-skin'
import { RecordPage, SectionPage } from './navigation.pages'
import { ProtoSwitch, realAddress, useNavState, type NavModel, type NavState } from './navigation.state'

const MODEL_NAME: Readonly<Record<NavModel, string>> = {
  a: 'front door',
  b: 'section bar',
  c: 'way-back line with a menu',
}

const GROUP_CLASS = 'flex shrink-0 items-center gap-1.5 sm:flex-wrap'

/**
 * The prototype's own switch: not part of any design. The harness's variant chips drop the prototype's keys, so
 * the model is switched here too, keeping the look and the screen. On a phone it is one line that scrolls sideways,
 * with the models by letter, so the page under it starts as high as it can.
 */
function Controls({ model, state }: { readonly model: NavModel; readonly state: NavState }) {
  return (
    <aside aria-label="Prototype controls" className="border-b border-dashed bg-muted/40 px-4 py-1.5 text-xs text-muted-foreground sm:py-2">
      <div className="hide-scrollbar flex items-center gap-x-4 gap-y-2 overflow-x-auto whitespace-nowrap sm:flex-wrap sm:gap-x-5 sm:overflow-visible sm:whitespace-normal">
        <span className="hidden font-semibold uppercase tracking-wide sm:inline">Prototype controls</span>
        <span className={GROUP_CLASS}>
          Model
          {(['a', 'b', 'c'] as const).map((key) => (
            <ProtoSwitch key={key} patch={{ v: key }} active={key === model}>
              {key.toUpperCase()}
              <span className="hidden sm:inline">&nbsp;· {MODEL_NAME[key]}</span>
            </ProtoSwitch>
          ))}
        </span>
        <span className={GROUP_CLASS}>
          Look
          <ProtoSwitch patch={{ aspect: undefined }} active={state.look === 'hub'}>
            Front door
          </ProtoSwitch>
          <ProtoSwitch patch={{ aspect: 'skin' }} active={state.look === 'skin'}>
            Parliament skin
          </ProtoSwitch>
        </span>
        <span className={GROUP_CLASS}>
          Screen
          <ProtoSwitch patch={{ ecran: undefined, sectiune: undefined, vot: undefined }} active={state.screen === 'principal'}>
            Main page
          </ProtoSwitch>
          <ProtoSwitch patch={{ ecran: 'sectiune', sectiune: 'voturi', vot: undefined }} active={state.screen === 'sectiune'}>
            A section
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
  )
}

/** One navigation model, on the screen and in the look the address names. */
export function ModelPage({ model }: { readonly model: NavModel }) {
  const state = useNavState()
  return (
    <div className="min-w-0">
      <Controls model={model} state={state} />
      {state.screen === 'principal' ? (
        state.look === 'hub' ? (
          <MainPageHub model={model} />
        ) : (
          <MainPageSkin model={model} />
        )
      ) : state.screen === 'sectiune' ? (
        <SectionPage model={model} look={state.look} section={state.section} />
      ) : (
        <RecordPage model={model} look={state.look} vote={state.vote} />
      )}
    </div>
  )
}
