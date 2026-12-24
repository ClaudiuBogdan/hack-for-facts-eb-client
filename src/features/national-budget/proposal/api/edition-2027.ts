import { editionId, snapshot } from './api-2027.json'

// The isolated dev import has its own ID for the same December annexes.
// Only the exact dev origin may use it. A new catalog token cannot select another edition.
const production = { editionId, snapshot }
const development = {
  editionId: '2027:dev_2027_assumed_20261223_pdf_v1',
  snapshot: 'a1.d025c7ebea188753994c6d29aeb1b876',
}

export function budgetEdition(apiUrl: string) {
  return new URL(apiUrl).origin === 'https://dev-api.transparenta.eu' ? development : production
}
