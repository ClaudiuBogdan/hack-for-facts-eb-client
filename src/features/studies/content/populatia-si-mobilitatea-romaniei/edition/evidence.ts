import { navigation } from './outline'
import { readSection } from './markdown'

const files = import.meta.glob<string>('../methodology/*.ro.md', { query: '?raw', import: 'default', eager: true })
export default Object.keys(files).sort().map((path) => {
  const name = path.split('/').pop() ?? ''
  const id = /^(\d{2})-(.+)\.ro\.md$/.exec(name)?.[2]
  if (!id) throw new Error(`Invalid methodology file ${name}`)
  const note = readSection(files[path], id.normalize('NFC'))
  for (const item of note.items) item.refs = item.refs.map((ref) => navigation.reference(ref, note.id))
  return note
})
