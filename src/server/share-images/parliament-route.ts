import { imageLocale } from './locale'
import { templates } from './registry'
import { shareImages, staticImage } from './service'
import type { BillShareModel } from './templates/bill'
import type { VoteShareModel } from './templates/vote'
import type { ShareTemplate } from './types'

/** The keys the API gives the votes of each chamber (`cdep:35923`, `senat:2AC78D15-…`): anything else has no page and causes no read. */
const VOTE_KEY = { camera: /^cdep:[1-9]\d{0,8}$/u, senat: /^senat:[0-9A-Fa-f]{8}(?:-[0-9A-Fa-f]{4}){3}-[0-9A-Fa-f]{12}$/u } as const
const isChamber = (value: string): value is keyof typeof VOTE_KEY => value === 'camera' || value === 'senat'
/** A bill of the Chamber („22763"), or one only the Senate has („senat:442-2025"). */
const BILL_KEY = /^(?:[1-9]\d{0,8}|senat:[1-9]\d{0,4}-(?:19|20)\d{2})$/u

type VoteLoad = ShareTemplate<{ readonly chamber: keyof typeof VOTE_KEY; readonly voteId: string }, VoteShareModel>['load']
type BillLoad = ShareTemplate<{ readonly billId: string }, BillShareModel>['load']

/** An hour, and an old picture for one more while a new one is made. */
const KEPT = { seconds: 3600, staleSeconds: 3600 } as const

/** `/parlament/voturi/$chamber/$voteId/share-image.png`. A vote does not change, but the steps of its bill, which say what it decided, do: kept as the bill's. */
export async function handleVoteShareImageRequest(request: Request, chamber: string, voteId: string, load: VoteLoad = templates.vote.load) {
  if (!isChamber(chamber) || !VOTE_KEY[chamber].test(voteId)) return staticImage(request, templates.vote)
  return shareImages.serve({ request, params: { chamber, voteId }, locale: imageLocale(new URL(request.url).searchParams), ...KEPT, template: { ...templates.vote, load } })
}

/** `/parlament/proiecte/$billId/share-image.png`. A bill moves on. */
export async function handleBillShareImageRequest(request: Request, billId: string, load: BillLoad = templates.bill.load) {
  if (!BILL_KEY.test(billId)) return staticImage(request, templates.bill)
  return shareImages.serve({ request, params: { billId }, locale: imageLocale(new URL(request.url).searchParams), ...KEPT, template: { ...templates.bill, load } })
}
