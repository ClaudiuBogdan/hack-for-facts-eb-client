import { clientSourceUrl } from '@/lib/outside-source-url'
import { PNRR_MIPE_SOURCE_URL } from './snapshot'

/**
 * A PNRR project's source as a reader may open it (owner, 5 Dec 2026). The API names the file MIPE's dashboard reads
 * (`.../generator/data/projects.json`, a `.json.gz` release file), which is not for readers: any such data address,
 * or none, becomes the dashboard page itself. A page the source publishes is kept.
 */
export function pnrrSourcePageUrl(sourceUrl: string | null | undefined): string {
  return clientSourceUrl(sourceUrl) ?? PNRR_MIPE_SOURCE_URL
}
