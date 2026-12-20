import { kinds } from './references'
import { useSearch } from '@tanstack/react-router'
import { STUDY_ROUTES, studyPath } from '@/features/studies/lib/study-head'
import { STUDY } from '..'
import { chapters, navigation } from './outline'

export const pages = { studiu: 'Studiul', vizual: 'Sinteză vizuală', play: 'Play', demografie: 'Demografie', metoda: 'Metodă și surse', erata: 'Erată' }
export type Page = keyof typeof pages
export function pageRoute(page: Page) {
  return STUDY_ROUTES[kinds[page]]
}

export function useStudyLinks() {
  const language = useSearch({
    from: '/studii/$slug',
    select: ({ lang }) => (lang === 'en' || lang === 'ro' ? '?lang=' + lang : ''),
  })
  const url = (page: Page, id = '') => studyPath(STUDY.slug, kinds[page]) + language + (id ? '#' + encodeURIComponent(id) : '')
  return { url, chapterLink: (n: number) => url('studiu', chapters[n].id) }
}
export const methods = navigation.methods ?? [
  'cum-se-citesc-rezultatele',
  'istorie-și-distribuție',
  'migrație-și-populație-rezidentă',
  'generații',
  'teritorii-și-mutări',
  'cât-de-departe-este-orașul-de-sat',
  'orașe-și-licee',
  'locuințe-și-muncă',
  'locul-de-muncă',
  'teritorii-și-mutări',
  'cum-am-comparat-propunerile-de-reorganizare',
  'cum-se-citesc-rezultatele',
]
export const inline = 'text-primary underline decoration-border underline-offset-4 hover:decoration-current'
export const subtle =
  'inline-flex items-center gap-2 text-sm leading-6 font-medium text-muted-foreground hover:text-foreground hover:underline underline-offset-4'

export const stories = navigation.stories ?? ['history', 'd01', 'd05', 'd07', 'd09', 'd02', 'd16', 'd12', 'work', 'd10', 'budget']
