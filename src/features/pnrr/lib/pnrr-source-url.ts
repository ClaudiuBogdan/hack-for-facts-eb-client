import { PNRR_MIPE_SOURCE_URL } from './snapshot'

/**
 * A PNRR project's source as a reader opens it (owner, 5 Dec 2026): MIPE's dashboard page. The API names the file the
 * dashboard reads (`.../generator/data/projects.json`, a `.json.gz` release file), which is not for readers, and the
 * links and the CSV say "MIPE dashboard", so the dashboard is the only address they may carry, whatever the API names.
 */
export function pnrrSourcePageUrl(_sourceUrl?: string | null): string {
  return PNRR_MIPE_SOURCE_URL
}
