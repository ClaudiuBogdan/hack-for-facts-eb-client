import { Trans } from '@lingui/react/macro'

/**
 * What a number of suppliers holds (`supplierCount`, `distinctSuppliers`): each one the API names, once, and all the others
 * together as one; the first ones' share counts them the same way. A purchase with no supplier in the data adds none. So it is
 * never called a number of firms.
 */
export function SuppliersNote() {
  return (
    <p>
      <Trans>Furnizorii fără nume sau cod afișat sunt numărați împreună, ca unul singur. Achizițiile fără furnizor în date nu intră în acest număr.</Trans>
    </p>
  )
}
