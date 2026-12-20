import { STUDY } from '..'
import { navigationFor } from './structure'

export const navigation = navigationFor(STUDY.chapters)

// Keep the directory available to every page without importing the article.
export const chapters = [
  { id: navigation.anchors[0], title: 'Introducere' },
  ...STUDY.chapters.map(({ anchor, title }) => ({ id: anchor, title: title.ro })),
  { id: navigation.anchors[navigation.anchors.length - 1], title: 'Ce am aflat despre România' },
]
