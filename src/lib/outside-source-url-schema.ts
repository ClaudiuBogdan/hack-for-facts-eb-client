import { z } from 'zod'
import { clientSourceUrl } from './outside-source-url'

/**
 * A nullable source address in a response schema, already as the page may show it: an outside API's address never
 * reaches the query cache (owner, 5 Dec 2026). Apart from `outside-source-url` so the PNRR worker, which reads only
 * the rule, does not bundle zod.
 */
export const clientSourceUrlSchema = z.string().nullable().transform(clientSourceUrl)
