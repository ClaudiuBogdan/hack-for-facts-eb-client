import note1990 from '../visuals/1990.ro.md?raw'

const files = import.meta.glob<string>('../visuals/[a-z]*.ro.md', { query: '?raw', import: 'default', eager: true })

function readCaption(raw: string) {
  const match = /^# (.+)\n\n## (.+)(?:\n\n### Introducere\n\n(.+))?(?:\n\n### Notă\n\n(.+))?$/u.exec(raw.trim().replace(/\r\n/g, '\n'))
  if (!match) throw new Error(`Invalid chart caption: ${raw.slice(0, 60)}`)
  const [, label, title, intro, note] = match
  return { label, title, intro, note }
}
export const captions = Object.fromEntries(
  Object.entries(files).map(([path, raw]) => [path.slice('../visuals/'.length, -'.ro.md'.length), readCaption(raw)])
)

const [heading, ...paragraphs] = note1990.trim().split(/\r?\n\r?\n/)
export const spike = { title: heading.slice(2), paragraphs }
