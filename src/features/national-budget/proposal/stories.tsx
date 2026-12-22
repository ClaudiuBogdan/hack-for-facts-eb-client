import type { ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { breakdown, change, findLine } from './api/proposal'
import { billion, percent } from './numbers'
import { lineLink } from './navigation'
import { frame, sectionTitle } from './shared'
import { COLOR } from './flow-layout'

const ministry = findLine('i18')!
const defence = findLine('d60')!
const education = findLine('d65')!
const economy = findLine('i35')!
const schools = breakdown(education)
const managed = schools.find((pair) => pair.other.id === 'i25')!.valuesRon.draft27!

// Three small weaves use the same proportions as their full-size detail pages.
function Filament({ values, compare }: { readonly values: readonly number[]; readonly compare: boolean }) {
  const total = values.reduce((sum, n) => sum + n, 0)
  const space = 38 / (values.length - 1)
  const paths = values.map((value, i) => {
    const y = values.slice(0, i).reduce((sum, n) => sum + (46 * n) / total, 0)
    const height = (46 * value) / total
    const count = Math.max(1, Math.round(height / 2.95))
    const part = height / count
    const d = Array.from({ length: count }, (_, index) => {
      const offset = y + part * index
      const start = (23 + offset).toFixed(3)
      const end = (4 + offset + space * i).toFixed(3)
      return `M0 ${start}H42 C152 ${start} 157 ${end} 277 ${end}H300`
    }).join('')
    return <path key={i} stroke={compare && i !== 1 ? '#4b4f6b' : 'currentColor'} strokeWidth={part * 0.69} d={d} />
  })
  return (
    <svg viewBox="0 0 300 92" preserveAspectRatio="none" fill="none" aria-hidden="true">
      {paths}
    </svg>
  )
}

type StoryProps = {
  readonly id: string
  readonly values: readonly number[]
  readonly title: string
  readonly prompt: string
  readonly children: ReactNode
  readonly color: string
  readonly compare?: boolean
}

function Story({ id, values, title, prompt, children, color, compare = false }: StoryProps) {
  return (
    <Link {...lineLink(id)} className="budget-story">
      <span style={{ color }}>
        <Filament values={values} compare={compare} />
      </span>
      <div>
        <h3>{title}</h3>
        <p>
          {children} <u>{prompt}</u>
        </p>
      </div>
    </Link>
  )
}

export function Stories() {
  const { initial26, prelim26, draft27 } = economy.valuesRon
  return (
    <section className="budget-stories">
      <div className={frame}>
        <h2 className={sectionTitle}>{t`Trage de un fir`}</h2>
        <Story
          id={ministry.id}
          color={COLOR['60']}
          values={[defence.valuesRon.draft27, ministry.valuesRon.draft27 - defence.valuesRon.draft27]}
          title={t`Ministerul Apărării ar primi mai mult decât prevede capitolul „Apărare”.`}
          prompt={t`Unde ar merge diferența?`}
        >
          <Trans>
            {billion(ministry.valuesRon.draft27)} față de {billion(defence.valuesRon.draft27)} miliarde de lei.
          </Trans>
        </Story>
        <Story
          id={education.id}
          color={COLOR['65']}
          values={schools.flatMap((pair) => pair.valuesRon.draft27 ?? [])}
          title={t`Opt instituții împart banii pentru învățământ.`}
          prompt={t`Cine primește restul?`}
        >
          <Trans>
            Din cele {billion(education.valuesRon.draft27)} miliarde de lei, {billion(managed)} ar fi gestionate de Ministerul
            Educației.
          </Trans>
        </Story>
        <Story
          id={economy.id}
          color={COLOR['84']}
          values={[prelim26, draft27, initial26]}
          compare
          title={t`La Ministerul Economiei, aceeași sumă poate însemna o creștere sau o scădere.`}
          prompt={t`Cu ce comparăm?`}
        >
          <Trans>
            {percent(change(economy.valuesRon, 'prelim26').percent)} față de estimarea pe 2026 și{' '}
            {percent(change(economy.valuesRon, 'initial26').percent)} față de bugetul inițial.
          </Trans>
        </Story>
      </div>
    </section>
  )
}
