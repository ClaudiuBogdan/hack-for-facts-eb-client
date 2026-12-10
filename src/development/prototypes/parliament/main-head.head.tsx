import type { ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { plural, t } from '@lingui/core/macro'
import { Trans, useLingui } from '@lingui/react/macro'
import { RuledFrame } from '@/components/landing-skin/ruled-frame'
import { CornerTicks, CruxMarks, TwoLayerLattice } from '@/features/landing/components/hero-chrome'
import { useParliamentFreshness, useParliamentHub } from '@/features/parliament/hooks/use-parliament-data'
import { useParliamentLocale } from '@/features/parliament/hooks/use-parliament-locale'
import { formatSyncDate } from '@/features/parliament/lib/formatting'
import { formatParliamentVoteDay } from '@/features/parliament/lib/freshness-format'
import { parliamentSiteKeys } from '@/features/parliament/lib/parliament-list-address'
import { PARLIAMENT_LIST_SECTIONS } from '@/features/parliament/lib/parliament-sections'
import { HUB_SHORTCUT_LINK_CLASS, HubWayHome } from '@/features/statistics/components/hub/hub-chrome'
import { HubInfoNote } from '@/features/statistics/components/hub/hub-info-note'

/**
 * The main page's head with the six lists in it (owner, 10 Dec 2026): the way home, the headline, the seats and the
 * lede as today, then "Sau mergi direct la" and the six lists, as the hubs link their other pages. The right column
 * is the variant's: the figures (a) or today's latest votes (b). The source line closes the head as today.
 *
 * The headline, the lede, the seats sentence and the source line are today's words (`parliament-main-head.tsx`),
 * so their translations hold; the seats sentence is drawn here because the real one is not exported.
 */

/** "330 de deputați și 136 de senatori." — the seats served for the current legislature (today's messages). */
function SeatsSentence({ camera, senat }: { readonly camera: number; readonly senat: number }) {
  const deputies = plural(camera, { one: '# deputat', few: '# deputați', other: '# de deputați' })
  const senators = plural(senat, { one: '# senator', few: '# senatori', other: '# de senatori' })
  return <>{t`${deputies} și ${senators}.`} </>
}

/** The six lists, in the section bar's order; "Proiecte" says its whole name here, as the list's title does. */
function Shortcuts() {
  const { i18n } = useLingui()
  return (
    // The legislation and elections hubs' row: the label on its own line on a phone, then the links wrap.
    <nav aria-label={t`Scurtături`} className="mt-6 flex flex-wrap items-baseline gap-x-4 sm:mt-7 sm:gap-x-5 sm:gap-y-1.5" data-main-head-shortcuts>
      <span className="basis-full text-sm text-muted-foreground sm:basis-auto">
        <Trans>Sau mergi direct la</Trans>
      </span>
      {PARLIAMENT_LIST_SECTIONS.map((section) => (
        <Link key={section.id} to={section.path} search={parliamentSiteKeys as never} className={HUB_SHORTCUT_LINK_CLASS}>
          {i18n._(section.id === 'proiecte' ? section.title : section.label)}
        </Link>
      ))}
    </nav>
  )
}

export function MainHeadHero({ latticeId, aside, asideFromLg = false }: { readonly latticeId: string; readonly aside: ReactNode; readonly asideFromLg?: boolean }) {
  const hub = useParliamentHub()
  const freshness = useParliamentFreshness()
  const locale = useParliamentLocale()
  const counts = hub.data?.memberCountByChamber
  const lastLoaded = freshness.data?.lastLoadedAt
  const latestVote = formatParliamentVoteDay(freshness.data?.latestVoteDate, locale)

  return (
    <section className="relative border-b">
      <TwoLayerLattice idPrefix={latticeId} />
      <RuledFrame marker="hero" className="py-8 sm:py-12 lg:pb-24 lg:pt-20">
        <CornerTicks />
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12 lg:gap-8">
          <div className="min-w-0 lg:col-span-7">
            <HubWayHome here={t`Parlament`} />
            <h1 className="mt-5 text-[clamp(2.2rem,8vw+0.6rem,2.75rem)] font-extrabold leading-[0.96] tracking-[-0.04em] text-foreground [word-spacing:0.06em] sm:text-6xl lg:text-7xl">
              <Trans>
                Parlamentul
                <br />
                României
              </Trans>
            </h1>
            <p className="mt-5 max-w-[46ch] text-balance text-lg leading-relaxed tracking-normal text-muted-foreground sm:text-xl">
              {counts ? <SeatsSentence camera={counts.camera} senat={counts.senat} /> : null}
              <Trans>Cum votează, ce proiecte de lege dezbat și ce spun în plen, din datele publice ale celor două camere.</Trans>
            </p>
            <Shortcuts />
          </div>
          <div className={asideFromLg ? 'hidden min-w-0 lg:col-span-5 lg:block' : 'min-w-0 lg:col-span-5'}>{aside}</div>
          <p className="min-w-0 text-sm text-muted-foreground lg:absolute lg:inset-x-8 lg:bottom-6">
            {t`Surse:`} <span className="font-medium text-foreground">cdep.ro</span>, <span className="font-medium text-foreground">senat.ro</span>
            {lastLoaded ? t`, date încărcate la ${formatSyncDate(lastLoaded, locale)}` : null}
            {latestVote ? t`, ultimul vot înregistrat: ${latestVote}` : null}{' '}
            <HubInfoNote label={t`Despre actualitatea datelor`}>
              <Trans>
                Data de mai sus este a ultimei încărcări a tabelelor Parlamentului. Nu toate sursele sunt la fel de recente: fiecare secțiune își arată
                propriile date.
              </Trans>
            </HubInfoNote>
          </p>
        </div>
        <span className="absolute inset-x-0 top-full z-30 mt-px" aria-hidden="true">
          <CruxMarks />
        </span>
      </RuledFrame>
    </section>
  )
}
