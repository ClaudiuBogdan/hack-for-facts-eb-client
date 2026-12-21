import { useEffect } from 'react'
import type { PrototypeDefinition } from '@/development/harness/entry'
import { studyPath, type StudyPageKind } from '@/features/studies/lib/study-head'

// Preserve bookmarks from the editorial review, including the former quiz hashes.
function redirectView(kind: StudyPageKind) {
  return function RedirectView() {
    useEffect(() => {
      const target = new URL(studyPath('populatia-si-mobilitatea-romaniei', kind), location.origin)
      const lang = new URLSearchParams(location.search).get('lang')
      if (lang === 'ro' || lang === 'en') target.searchParams.set('lang', lang)
      if (kind === 'play') {
        const id = location.hash.slice(1)
        if (id && id !== 'romania') target.searchParams.set('loc', id)
      } else target.hash = location.hash
      location.replace(target)
    }, [])
    return null
  }
}

export const prototype = {
  title: 'România dincolo de granițele administrative',
  standalone: true,
  compare: ['studiu'],
  variants: {
    studiu: { title: 'Studiul', component: redirectView('article') },
    vizual: { title: 'Sinteză vizuală', component: redirectView('visuals') },
    play: { title: 'Play', component: redirectView('play') },
    local: { title: 'Date locale', component: redirectView('play') },
    metoda: { title: 'Metodă și surse', component: redirectView('methodology') },
    erata: { title: 'Erată', component: redirectView('editions') },
  },
} satisfies PrototypeDefinition
