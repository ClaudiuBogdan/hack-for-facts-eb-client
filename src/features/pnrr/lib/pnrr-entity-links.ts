import { msg } from '@lingui/core/macro'
import type { MessageDescriptor } from '@lingui/core'
import type { PnrrEntityKind } from '../api/pnrr-entity-kind'

export type PnrrEntityLink = {
  readonly to: '/entities/$cui' | '/procurement/institutions/$cui' | '/companies/$cui' | '/procurement/suppliers/$cui' | '/ngos/$cui'
  readonly label: MessageDescriptor
}

const LINKS: Readonly<Record<PnrrEntityKind, readonly PnrrEntityLink[]>> = {
  public_entity: [
    { to: '/entities/$cui', label: msg`Institution budget` },
    { to: '/procurement/institutions/$cui', label: msg`Public procurement` },
  ],
  company: [
    { to: '/companies/$cui', label: msg`Company profile` },
    { to: '/procurement/suppliers/$cui', label: msg`Contracts won` },
  ],
  ngo: [{ to: '/ngos/$cui', label: msg`NGO profile` }],
}

/** Our pages for a beneficiary of this kind (owner, 6 Dec 2026); none when the kind is unknown. */
export function entityLinksForKind(kind: PnrrEntityKind | null): readonly PnrrEntityLink[] {
  return kind ? LINKS[kind] : []
}
