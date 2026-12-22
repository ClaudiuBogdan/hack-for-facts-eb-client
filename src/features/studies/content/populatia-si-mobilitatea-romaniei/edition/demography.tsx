import { STUDY_ARTICLE_LAYOUT as layout, STUDY_ARTICLE_TYPE as type } from '@/features/studies/components/study-theme'
import { Heading, Shell } from './layout'
import { inline } from './links'
import { BlockText } from './passage'
import { sections } from './demography-content'
import curves from './lorenz.json'

const series = [
  ['employees_2024', 'Salariați 2024', 'text-blue-700 dark:text-blue-400', undefined],
  ['resident_2021', 'Rezidenți 2021', 'text-foreground', '9 4'],
  ['age75plus', 'Rezidenți 75+ în 2021', 'text-teal-700 dark:text-teal-400', '3 3'],
] as const

// One point per percentile. Between successive UATs interpolate the cumulative totals linearly.
function Lorenz() {
  return (
    <figure className="my-8 max-w-xl">
      <figcaption className="text-sm font-medium">Curbe Lorenz · Pondere cumulată din total</figcaption>
      <svg viewBox="0 0 360 254" className="w-full text-[11px]" role="img"
        aria-label="Distribuția salariaților se îndepărtează cel mai mult de diagonala egalității. Valorile sunt în tabelul de mai sus.">
        {[0, 25, 50, 75, 100].map(tick => (
          <g key={tick} fill="currentColor">
            <path d={'M40 ' + (218 - 2 * tick) + 'h300'} stroke="currentColor" opacity=".14" />
            <text x="34" y={222 - 2 * tick} textAnchor="end">{tick}%</text>
            <text x={40 + tick * 3} y="234" textAnchor="middle">{tick}%</text>
          </g>
        ))}
        <path d="M40 218L340 18" stroke="currentColor" strokeDasharray="2 3" opacity=".55" />
        {series.map(([key, , color, dash]) => (
          <polyline key={key} className={color} fill="none" stroke="currentColor" strokeWidth="2" strokeDasharray={dash}
            points={curves[key].map((share, i) => [40 + 3 * i, 218 - 2 * share].join(',')).join(' ')} />
        ))}
        <text x="190" y="252" fill="currentColor" textAnchor="middle">Pondere cumulată a localităților</text>
      </svg>
      <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-sm">
        {series.map(([key, label, color, dash]) => (
          <li key={key} className="flex items-center gap-1">
            <svg width="26" height="8" aria-hidden className={color}>
              <path d="M0 4H26" stroke="currentColor" strokeWidth="2" strokeDasharray={dash} />
            </svg>
            {label}
          </li>
        ))}
      </ul>
    </figure>
  )
}

export function Demography() {
  return (
    <Shell page="demografie">
      <Heading title="Analiză demografică">
        Cum se schimbă imaginea României când privim aceleași localități prin prisma muncii, vârstei și domiciliului?
      </Heading>
      <div className={layout.page + ' grid items-start gap-9 @4xl/article:grid-cols-[15rem_minmax(0,48rem)] @4xl/article:gap-16'}>
        <nav aria-label="Cuprinsul analizei" className="grid gap-4 text-sm @4xl/article:sticky @4xl/article:top-24">
          {sections.map(({ id, title }) => <a key={id} href={'#' + id} className={inline}>{title}</a>)}
        </nav>
        <div className="min-w-0 space-y-14 pb-16">
          {sections.map(({ id, title, items }) => (
            <section id={id} key={id} className="scroll-mt-24 space-y-5 leading-7">
              <h2 className={type.subheading}>{title}</h2>
              {items.map((block, i) => (
                <div key={i}>
                  <BlockText block={block} />
                  {block.text === '### Cum se citește curba Lorenz?' && <Lorenz />}
                </div>
              ))}
            </section>
          ))}
        </div>
      </div>
    </Shell>
  )
}
