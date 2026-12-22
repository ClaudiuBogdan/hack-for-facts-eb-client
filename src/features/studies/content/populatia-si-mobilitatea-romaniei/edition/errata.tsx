import { STUDY } from '..'
import { revisions } from './revisions'
import { formatEditionDate } from './edition-date'
import { STUDY_ARTICLE_LAYOUT as layout, STUDY_ARTICLE_TYPE as type } from '@/features/studies/components/study-theme'
import { Shell, Heading } from './layout'
import { useStudyLinks, inline } from './links'

export function Errata() {
  const { url, chapterLink } = useStudyLinks()
  const corrections = STUDY.status === 'published' ? revisions : []
  return (
    <Shell page="erata">
      <Heading title="Ediții și corecturi">
        {STUDY.status !== 'published'
          ? 'După publicarea studiului, vom nota aici eventualele corecturi și cum afectează ele concluziile.'
          : corrections.length === 0
            ? 'Până acum nu am publicat nicio corectură.'
            : 'Ce am corectat, de ce și cum se schimbă concluziile studiului.'}
      </Heading>
      <div className={layout.page + ' max-w-[84rem]'}>
        <div className="max-w-4xl border-t">
          {STUDY.publishedAt && (
            <p className="border-b py-6">
              Prima ediție web a fost publicată pe <time dateTime={STUDY.publishedAt}>{formatEditionDate(STUDY.publishedAt)}</time>.
            </p>
          )}
          {corrections.map((item) => (
            <div key={item.date + item.title} className="grid gap-4 border-b py-8 @3xl/article:grid-cols-[13rem_1fr]">
              <span className={type.label}>{item.date}</span>
              <div className="space-y-4">
                <h2 className="text-xl leading-7 font-semibold">{item.title}</h2>
                <p className="text-lg leading-8">{item.text}</p>
                <div className="flex flex-wrap gap-5">
                  <a href={chapterLink(item.n)} className={inline}>
                    Capitolul {item.n}
                  </a>
                  <a href={url('metoda', item.note)} className={inline}>
                    Sursa și calculul
                  </a>
                </div>
              </div>
            </div>
          ))}
          <p className="max-w-2xl py-8">
            Dacă observați o eroare, trimiteți pasajul și sursa la{' '}
            <a className={inline} href="mailto:contact@transparenta.eu">
              contact@transparenta.eu
            </a>
            .
          </p>
        </div>
      </div>
    </Shell>
  )
}
