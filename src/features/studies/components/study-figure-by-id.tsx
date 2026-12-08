import { readStudyFigures } from '../lib/study-figures'
import { StudyFigure } from './study-figure'
import { useStudy } from './use-study'

/** `<Figure id="…" />` in a chapter: the study's figure with that id. */
export function StudyFigureById({ id }: { readonly id: string }) {
  const { study } = useStudy()
  const figure = readStudyFigures(study.slug).FIGURES.find((candidate) => candidate.id === id)
  if (!figure) throw new Error(`Unknown study figure: ${id}`)
  return <StudyFigure figure={figure} />
}
