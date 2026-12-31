import { Trans } from '@lingui/react/macro'
import { CAPTION_CLASS } from '../supplier/supplier-parts'

/** The caption over a drawing of contracts (`YearMarks`), and how its scale is read. */
export function MarksHeading({ caption }: { readonly caption: string }) {
  return (
    <>
      <h3 className={CAPTION_CLASS}>{caption}</h3>
      <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
        <Trans>Fiecare punct e un contract. Pe scara din stânga, fiecare treaptă e de zece ori mai mare.</Trans>
      </p>
    </>
  )
}
