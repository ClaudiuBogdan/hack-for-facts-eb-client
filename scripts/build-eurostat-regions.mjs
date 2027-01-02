// Rebuild the display names from Eurostat's public JSON-stat response.
// Usage: node scripts/build-eurostat-regions.mjs [downloaded-json-stat-file]
// The published snapshot supplies membership. A label never creates a series.
import { readFile, writeFile } from 'node:fs/promises'

const source = 'https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/tgs00111?lang=en&time=2024'
const file = process.argv[2]
const data = file ? JSON.parse(await readFile(file, 'utf8')) : await (await fetch(source)).json()
const labels = data.dimension.geo.category.label
const entries = Object.entries(labels).sort(([a], [b]) => a.localeCompare(b, 'en'))
if (
  !/NUTS 2/i.test(data.label) ||
  !labels.RO11 ||
  entries.some(
    ([code, name]) => !/^[A-Z]{2}[A-Z0-9]{2}$/.test(code) || typeof name !== 'string' || name.trim().length === 0
  )
)
  throw new Error('Review the Eurostat NUTS 2 code list before updating the labels')
await writeFile(
  'src/features/eurostat/dataset/explore/region-names.json',
  JSON.stringify(Object.fromEntries(entries), null, 2) + '\n'
)
