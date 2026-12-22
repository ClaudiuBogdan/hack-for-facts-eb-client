import { studyPath } from '../../../lib/study-head'
import { SOURCES, STUDY } from '..'
import article from './article'
import { notice } from './credits'
import { sections as demography } from './demography-content'
import methodology from './evidence'
import type { Page } from './links'
import { kinds, referenceUrl } from './references'

const texts = { article, methodology, demography }
const titles = { article: STUDY.title.ro, methodology: 'Metodologie și surse', demography: 'Analiză demografică' }
const sources = new Map(SOURCES.map(source => [source.id, source]))

// Resolve the same validated passages and citations as the reader, without browser controls or local file paths.
export function renderStudyMarkdown(kind: keyof typeof texts, origin: string) {
  const page = new URL(studyPath(STUDY.slug, kind), origin)
  const url = (key: Page, id?: string) => studyPath(STUDY.slug, kinds[key]) + (id ? '#' + encodeURIComponent(id) : '')
  const link = (label: string, href: string) => {
    const target = new URL(href, page).href.replace(/\(/g, '%28').replace(/\)/g, '%29')
    return `[${label}](${target})`
  }
  const lines = [
    '# ' + titles[kind],
    link(STUDY.title.ro, url('studiu')) + ' · TRANSPARENTA.EU · ' + STUDY.revisedAt,
    notice,
    [link('Sinteză vizuală', url('vizual')), link(titles.methodology, url('metoda')), link(titles.demography, url('demografie'))].join(' · '),
  ]
  for (const section of texts[kind]) {
    lines.push('## ' + link(section.title, '#' + encodeURIComponent(section.id)))
    for (const item of section.items) {
      if (item.text) lines.push(item.text)
      const refs = new Set<string>()
      for (const [label, ref] of item.refs) {
        if (label === 'source') {
          const source = sources.get(ref)
          if (!source) throw new Error('Unresolved study source ' + ref)
          refs.add(link(source.publisher + ' · ' + source.title.ro, source.original?.url ?? source.url))
        } else if (/^(https?:|[?#])/.test(ref)) {
          refs.add(link(label, referenceUrl(ref, url)))
        } else {
          refs.add('Arhiva studiului · ' + label)
        }
      }
      if (item.method) refs.add(link('Metodă', url('metoda', item.method)))
      if (refs.size) lines.push('> ' + [...refs].join(' · '))
    }
  }
  return lines.join('\n\n') + '\n'
}
