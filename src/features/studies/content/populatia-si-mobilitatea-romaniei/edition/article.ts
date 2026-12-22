import { formatStudyClaim } from '@/features/studies/lib/study-format'
import { CLAIMS, STUDY } from '..'
import { readSection } from './markdown'
import { chapters } from './outline'
import snapshot from './reviewed-values.json'

const files = import.meta.glob<string>('../chapters/*.ro.mdx', { query: '?raw', import: 'default', eager: true })
// W keys preserve the reviewed December edition's display strings. Sources stay on the passage.
const values = new Map(Object.entries(snapshot))
for (const claim of CLAIMS) values.set(claim.id, formatStudyClaim(claim, 'ro'))

// Round only the chapter summary. The underlying counts stay in the verified register.
const gap = CLAIMS.find((claim) => claim.id === 'INV09.coreGap')
if (!gap?.denominator || gap.numerator === undefined) throw new Error('Missing metropolitan population counts')
const residents = gap.denominator
const domiciles = residents + gap.numerator
values.set('INV09.coreDomicileMillions', Math.round(domiciles / 1_000_000) + ' milioane')
values.set('INV09.coreResidentMillions', (residents / 1_000_000).toLocaleString('ro-RO', { maximumFractionDigits: 1 }) + ' milioane')
const net = CLAIMS.find((claim) => claim.id === 'BAL.net')?.value
const loss = CLAIMS.find((claim) => claim.id === 'BAL.naturalLoss')?.value
if (net === undefined || !loss) throw new Error('Missing migration or natural balance')
values.set('BAL.coverageRounded', Math.round(100 * net / loss) + '%')

const filenames = ['00-introducere', ...STUDY.chapters.map(({ id }) => id), String(chapters.length - 1).padStart(2, '0') + '-concluzii']
export default chapters.map(({ id }, index) => {
  const path = `../chapters/${filenames[index]}.ro.mdx`
  if (!files[path]) throw new Error(`Missing ${path}`)
  return readSection(files[path], id, values)
})
