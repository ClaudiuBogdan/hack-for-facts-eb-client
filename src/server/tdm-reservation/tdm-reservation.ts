import { headerOnNodeResponses } from '../node-response-header'

/**
 * The site's reservation of text-and-data-mining rights (Directive (EU) 2019/790 Art. 4(3)), in the machine-readable
 * form of the TDM Reservation Protocol (W3C Community Group report, 2024): `tdm-reservation: 1` on every response the
 * server writes, beside `/.well-known/tdmrep.json` for the whole site. The flag is binary; the uses the site still
 * welcomes (search, AI answers with a link) are stated by Content-Signal and the Terms. Owner, 1 Dec 2026:
 * docs/seo-agent-readiness/tdm-reservation.md.
 */
export const TDM_RESERVATION_HEADER = 'tdm-reservation'
export const TDM_RESERVATION_VALUE = '1'

/** Installs the header on every response Node writes (`headerOnNodeResponses`); returns the uninstall. */
export function reserveTdmOnNodeResponses(prototype: Parameters<typeof headerOnNodeResponses>[0]): () => void {
  return headerOnNodeResponses(prototype, TDM_RESERVATION_HEADER, TDM_RESERVATION_VALUE)
}
