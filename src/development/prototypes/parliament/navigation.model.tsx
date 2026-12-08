import { MainPageHub } from './navigation.main-hub'
import { MainPageSkin } from './navigation.main-skin'
import { RecordPage, SectionPage } from './navigation.pages'
import { ProtoSwitch, realAddress, useNavState, type NavModel, type NavState } from './navigation.state'

const MODEL_NAME: Readonly<Record<NavModel, string>> = {
  a: 'A · front door',
  b: 'B · section bar',
  c: 'C · way-back line with a menu',
}

/**
 * The prototype's own switch: not part of any design. The harness's variant chips drop the prototype's keys, so
 * the model is switched here too, keeping the look and the screen.
 */
function Controls({ model, state }: { readonly model: NavModel; readonly state: NavState }) {
  return (
    <aside aria-label="Prototype controls" className="flex flex-wrap items-center gap-x-5 gap-y-2 border-b border-dashed bg-muted/40 px-4 py-2 text-xs text-muted-foreground">
      <span className="font-semibold uppercase tracking-wide">Prototype controls</span>
      <span className="flex flex-wrap items-center gap-1.5">
        Model
        {(['a', 'b', 'c'] as const).map((key) => (
          <ProtoSwitch key={key} patch={{ v: key }} active={key === model}>
            {MODEL_NAME[key]}
          </ProtoSwitch>
        ))}
      </span>
      <span className="flex flex-wrap items-center gap-1.5">
        Look
        <ProtoSwitch patch={{ aspect: undefined }} active={state.look === 'hub'}>
          Front door
        </ProtoSwitch>
        <ProtoSwitch patch={{ aspect: 'skin' }} active={state.look === 'skin'}>
          Parliament skin
        </ProtoSwitch>
      </span>
      <span className="flex flex-wrap items-center gap-1.5">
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
      <span>
        Address on the real site: <code className="font-mono text-foreground">{realAddress(state)}</code>
      </span>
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
