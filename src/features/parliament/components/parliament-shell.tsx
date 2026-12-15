import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { useState, type ReactNode } from 'react'
import { Info } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { BLANK_IMAGE_SRC, WIDE_SCREEN_ART_MEDIA } from '@/lib/wide-screen-art'
import parliamentHeader1280 from '../assets/header-parliament-allegory-1280.webp'
import parliamentHeader768 from '../assets/header-parliament-allegory-768.webp'
import {
  useParliamentFreshness,
  useParliamentHub,
} from '../hooks/use-parliament-data'
import { useParliamentLocale } from '../hooks/use-parliament-locale'
import { formatSyncDate } from '../lib/formatting'
import {
  parliamentHeaderDescriptionClassName,
  parliamentHeaderHeroClassName,
  parliamentHeaderMetaClassName,
  parliamentHeaderStatClassName,
  parliamentHeaderStatLabelClassName,
  parliamentHeaderStatValueClassName,
  parliamentHeaderTitleClassName,
  parliamentHeaderTitleLineClassName,
  parliamentHeaderTitleStyle,
} from '../lib/header-theme'
import { formatParliamentVoteDay } from '../lib/freshness-format'
import { ParliamentInfoSheet } from './parliament-info-sheet'
import { ParliamentTabNav, type ParliamentTab } from './parliament-tab-nav'

type Props = {
  readonly activeTab: ParliamentTab
  readonly children: ReactNode
  readonly actions?: ReactNode
}

/** Shared layout — UK Parliament typography on default surface */
export function ParliamentShell({ activeTab, children, actions }: Props) {
  const [infoOpen, setInfoOpen] = useState(false)
  const locale = useParliamentLocale()
  const { data, isError } = useParliamentHub()
  const { data: freshness } = useParliamentFreshness()

  const legislatureLabel = data?.legislature.label ?? t`Legislatura curentă`
  // When the DATA was last loaded (`lastLoadedAt`), never the request time;
  // absent when the API has no freshness signal, and the line then omits it.
  const lastSynced = freshness?.lastLoadedAt
  // The freshness line used to sit on the hub body, repeating "Actualizat …"
  // that this meta line already carries. Only the part it ADDS moves up here.
  const latestVote = formatParliamentVoteDay(freshness?.latestVoteDate, locale)
  const updated = lastSynced ? formatSyncDate(lastSynced, locale) : null

  return (
    <div className="min-h-screen min-w-0 bg-background">
      <header className="border-b-2 border-[var(--pnrr-border)] bg-background">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div
            className={cn(
              parliamentHeaderHeroClassName,
              'relative overflow-hidden xl:min-h-[32rem]',
            )}
          >
            <div
              className="pointer-events-none absolute inset-y-0 right-0 hidden w-[74%] items-end justify-end xl:flex"
              aria-hidden="true"
            >
              {/* The column shows only from `xl`: the source is bound to the
                  same width, so a phone keeps the blank fallback and fetches
                  nothing (see `wide-screen-art.ts`). */}
              <picture className="contents">
                <source
                  media={WIDE_SCREEN_ART_MEDIA}
                  srcSet={`${parliamentHeader768} 768w, ${parliamentHeader1280} 1280w`}
                  sizes="74vw"
                />
                <img
                  src={BLANK_IMAGE_SRC}
                  width={1280}
                  height={687}
                  alt=""
                  decoding="async"
                  fetchPriority="high"
                  draggable={false}
                  className="h-full w-full object-contain object-right-bottom"
                />
              </picture>
            </div>

            <div className="absolute right-0 top-0 z-20 flex items-center gap-2 sm:top-1">
              <Button
                variant="outline"
                size="icon"
                className="h-9 w-9 rounded-none border-2"
                onClick={() => setInfoOpen(true)}
                aria-label={t`Informații despre date`}
              >
                <Info className="h-4 w-4" aria-hidden />
              </Button>
              {actions}
            </div>

            <div className="relative z-10 min-w-0 pr-12 xl:max-w-[48%] xl:pr-0">
              <h1
                className={parliamentHeaderTitleClassName}
                style={parliamentHeaderTitleStyle}
              >
                <Trans>
                  <span className={parliamentHeaderTitleLineClassName}>Parlamentul</span>
                  <span className={parliamentHeaderTitleLineClassName}>României</span>
                </Trans>
              </h1>
              <p
                className={cn(
                  parliamentHeaderDescriptionClassName,
                  'mt-6 sm:mt-8',
                )}
              >
                <Trans>
                  Parlamentul României este format din Camera Deputaților și
                  Senat. Cele două camere adoptă legi, controlează activitatea
                  Guvernului și dezbat deciziile importante pentru țară.
                </Trans>
              </p>
              <p className={cn(parliamentHeaderMetaClassName, 'mt-4')}>
                {legislatureLabel}
                {updated ? ` · ${t`Actualizat ${updated}`}` : null}
                {latestVote
                  ? ` · ${t`ultimul vot înregistrat: ${latestVote}`}`
                  : null}
              </p>

              {isError && !data ? null : (
                // min-h reserves the chip row (border-2 + py-2 + text-base =
                // 44px) while the counts load, so they cannot push the tab nav
                // and the page down when they arrive.
                <div className="mt-8 flex min-h-11 flex-wrap gap-3">
                  {data ? (
                    <>
                      <div className={parliamentHeaderStatClassName}>
                        <span className={parliamentHeaderStatValueClassName}>
                          {data.memberCountByChamber.camera}
                        </span>
                        <span className={parliamentHeaderStatLabelClassName}>
                          {t`deputați`}
                        </span>
                      </div>
                      <div className={parliamentHeaderStatClassName}>
                        <span className={parliamentHeaderStatValueClassName}>
                          {data.memberCountByChamber.senat}
                        </span>
                        <span className={parliamentHeaderStatLabelClassName}>
                          {t`senatori`}
                        </span>
                      </div>
                    </>
                  ) : null}
                </div>
              )}
            </div>
          </div>

          <div className="border-t-2 border-[var(--pnrr-border)]">
            <ParliamentTabNav activeTab={activeTab} />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        {children}
      </main>

      <ParliamentInfoSheet
        open={infoOpen}
        onOpenChange={setInfoOpen}
        lastSyncedAt={lastSynced}
        sources={data?.sources}
      />
    </div>
  )
}
