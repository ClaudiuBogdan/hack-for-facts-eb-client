import { useHydrated } from '@tanstack/react-router'
import { contribution } from './credits'
import { useState } from 'react'
import { ArrowRight, Plus } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { STUDY_ARTICLE_LAYOUT as layout, STUDY_ARTICLE_TYPE as type } from '@/features/studies/components/study-theme'
import { SOURCES } from '@/features/studies/content/populatia-si-mobilitatea-romaniei'
import { Shell, Heading } from './layout'
import { useStudyLinks, inline, subtle, methods } from './links'
import { BlockText } from './passage'
import notes from './evidence'
import { chapters } from './outline'
import { norm } from './normalize'

const searchable = notes.map((note) => norm(JSON.stringify(note)))

export function Evidence() {
  const { url, chapterLink } = useStudyLinks()
  const [q, setQ] = useState('')
  const needle = norm(q)
  const scenarios = notes.findIndex((x) => x.id === 'cum-am-comparat-propunerile-de-reorganizare')
  const checks = notes.findIndex((x) => x.id === 'întrebările-din-manuscris-și-verificările-din-12-decembrie-2026')
  const visible = notes.filter((_, i) => !needle || searchable[i].includes(needle))
  return (
    <Shell page="metoda">
      <Heading title="Metodă și surse">
        Cum am ajuns de la datele publice la concluziile studiului. Pentru fiecare comparație explicăm pe cine am numărat, în ce perioadă și cât
        de departe putem merge cu interpretarea.
        {' '}<a className={inline} href={url('demografie')}>Vezi analiza demografică și comparațiile între generații.</a>
      </Heading>
      <div className={layout.page + ' grid items-start gap-9 @4xl/article:grid-cols-[15rem_minmax(0,48rem)] @4xl/article:gap-16'}>
        <aside className="space-y-4 @4xl/article:sticky @4xl/article:top-24">
          {useHydrated() && (
            <>
              <label htmlFor="findSource" className="block text-sm font-medium">
                Caută în documentație
              </label>
              <Input id="findSource" type="search" placeholder="Ex. domiciliu, navetă" value={q} onChange={(e) => setQ(e.target.value)} />
            </>
          )}
          <nav className="flex flex-wrap gap-3 @4xl/article:grid">
            {[
              ['surse', 'Surse principale'],
              ['metode', 'Metode de calcul'],
              ['simulari', 'Scenarii administrative'],
              ['controale', 'Verificări suplimentare'],
              ['autori', 'Autori și contribuții'],
            ].map(([id, t]) => (
              <a key={id} className={subtle} href={'#' + id} onClick={() => setQ('')}>
                {t}
              </a>
            ))}
          </nav>
        </aside>
        <div className="min-w-0">
          <section id="surse" className="scroll-mt-20">
            <h2 className={type.subheading}>Surse principale</h2>
            <p className="mt-4 max-w-2xl text-base leading-7">
              Recensămintele descriu locul în care oamenii trăiesc de obicei. Evidența domiciliilor descrie adresa din acte. Păstrăm cele două
              serii separate. La fel distingem traseele estimate de deplasările observate.
            </p>
            <div className="mt-5 divide-y border-y">
              {SOURCES.filter((s) => norm(s.id + ' ' + s.title.ro + ' ' + s.publisher).includes(needle)).map((s) => (
                <a
                  href={s.original?.url ?? s.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  key={s.id}
                  id={'sursa-' + s.id}
                  className="flex scroll-mt-24 items-start justify-between gap-5 py-3 text-sm hover:underline"
                >
                  <span>
                    {s.title.ro}
                    <span className="mt-1 block text-xs text-muted-foreground">
                      {s.publisher} · {s.edition}
                    </span>
                  </span>
                  <ArrowRight size={16} className="shrink-0 -rotate-45" />
                </a>
              ))}
            </div>
            <p className="mt-4 text-sm leading-6 text-muted-foreground">
              Documentele originale sunt legate direct acolo unde au adresă publică. „Arhiva studiului” indică un fișier de lucru identificat
              prin nume. Aceste fișiere nu sunt disponibile pentru descărcare din această ediție.
            </p>
          </section>
          {q && (
            <p role="status" className="mt-6">
              {visible.length} secțiuni găsite în note.
            </p>
          )}
          {(
            [
              [0, scenarios, 'metode', 'Metode de calcul'],
              [scenarios, checks, 'simulari', 'Scenarii administrative'],
              [checks, notes.length, 'controale', 'Verificări suplimentare'],
            ] as const
          ).map(([start, end, id, title]) => (
            <section key={id} id={id} className="mt-12 scroll-mt-20">
              <h2 className={type.subheading + ' mb-4'}>{title}</h2>
              {notes
                .slice(start, end)
                .filter((x) => visible.includes(x))
                .map((note) => (
                  <details suppressHydrationWarning id={note.id} key={note.id} className="group scroll-mt-20 border-t last:border-b">
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-3 py-5 text-lg font-medium [overflow-wrap:anywhere] [&::-webkit-details-marker]:hidden">
                      {note.title}
                      <Plus className="shrink-0 group-open:rotate-45" size={18} />
                    </summary>
                    <div className="max-w-[44rem] space-y-5 pb-9 text-base leading-7">
                      {note.items.map((b, j) => (
                        <BlockText key={j} block={b} />
                      ))}
                      {chapters.map((c, i) =>
                        methods[i] === note.id ? (
                          <a key={c.id} href={chapterLink(i)} className={subtle + ' block'}>
                            ← {c.title}
                          </a>
                        ) : null,
                      )}
                    </div>
                  </details>
                ))}
            </section>
          ))}
          <section id="autori" className="mt-14 max-w-2xl scroll-mt-20 space-y-4 text-base leading-7">
            <h2 className={type.subheading}>Autori și contribuții</h2>
            <p>{contribution}</p>
            <a href={url('erata')} className={inline}>
              Ediții și corecturi
            </a>
          </section>
        </div>
      </div>
    </Shell>
  )
}
