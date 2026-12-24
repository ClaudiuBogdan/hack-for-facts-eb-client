import { withheldTitleReason, withheldTitleText } from './withheld-title-text'

/**
 * A record whose title the API withholds, in a list. Never a stand-in built from its other facts: `facts` only give a
 * link that holds nothing else a name of its own, so that two such records are told apart without seeing the row.
 */
export function WithheldTitle({ facts = [] }: { readonly facts?: readonly string[] }) {
  return (
    <span title={withheldTitleReason()}>
      {withheldTitleText()}
      {facts.length > 0 ? <span className="sr-only">, {facts.join(', ')}</span> : null}
    </span>
  )
}

/** The reason in full, under a record's own title. */
export function WithheldTitleNote({ className }: { readonly className?: string }) {
  return <p className={className}>{withheldTitleReason()}</p>
}

/** The same once under a list, beside the two words its rows use: readable without a pointer, on any screen. */
export function WithheldTitleLegend({ className }: { readonly className?: string }) {
  return (
    <p className={className}>
      <strong>{withheldTitleText()}</strong> · <span>{withheldTitleReason()}</span>
    </p>
  )
}
