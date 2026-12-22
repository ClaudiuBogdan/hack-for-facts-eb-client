/** A contract award's page as the router writes it: the id's colons stay as they are. */
export function contractAwardPath(id: string): string {
  return `/procurement/contract-awards/${encodeURIComponent(id).replace(/%3A/giu, ':')}`
}

export function procurementRecordPath(grain: 'contract' | 'direct_acquisition', id: string): string {
  return grain === 'contract' ? contractAwardPath(id) : `/procurement/direct-acquisitions/${encodeURIComponent(id)}`
}
