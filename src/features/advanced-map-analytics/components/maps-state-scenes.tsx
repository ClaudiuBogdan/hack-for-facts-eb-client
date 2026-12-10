import { useState, type ReactNode } from 'react'
import { Link, useCanGoBack } from '@tanstack/react-router'
import { ArrowLeft, Home, RefreshCcw } from 'lucide-react'
import { t } from '@lingui/core/macro'
import { ErrorScene, SCENE_BUTTON, SCENE_PICTURE } from '@/components/errors/error-scene'
import { PageCharacter } from '@/components/errors/page-character'
import { Button } from '@/components/ui/button'
import { useMapsLangSearch } from '@/features/maps-hub/navigation/maps-search'
import { cn } from '@/lib/utils'

/** A scene's button: 44 px on a phone. */
const BUTTON = cn(SCENE_BUTTON, 'max-sm:h-11')

function HomeButton({ variant }: Readonly<{ variant: 'default' | 'outline' }>) {
  const lang = useMapsLangSearch()
  return (
    <Button asChild variant={variant} size="lg" className={BUTTON}>
      <Link to="/" search={lang}>
        <Home aria-hidden="true" />
        {t`Mergi la prima pagină`}
      </Link>
    </Button>
  )
}

function ListButton({ list }: Readonly<{ list: 'maps' | 'series' }>) {
  const lang = useMapsLangSearch()
  return (
    <Button asChild size="lg" className={BUTTON}>
      {list === 'maps' ? (
        <Link to="/maps/editor" search={lang}>
          {t`Go to Maps`}
        </Link>
      ) : (
        <Link to="/maps/datasets" search={lang}>
          {t`Go to Data series`}
        </Link>
      )}
    </Button>
  )
}

/**
 * A map or a data series that is not there for this reader (the API's 404: unknown, not theirs, or no longer public),
 * as the site's 404: the page character searching, the way to the reader's list (home, without a list), and back when
 * the reader came from another page.
 */
export function MapsMissingScene({ title, lede, list }: Readonly<{ title: string; lede: string; list?: 'maps' | 'series' }>) {
  const canGoBack = useCanGoBack()
  return (
    <ErrorScene
      fillScreen
      caption="404"
      title={title}
      lede={lede}
      picture={<PageCharacter mood="search" label={t`O filă desenată în pixeli care caută cu o lupă`} className={SCENE_PICTURE} />}
      actions={
        <>
          {list ? <ListButton list={list} /> : <HomeButton variant="default" />}
          {canGoBack ? (
            <Button variant="outline" size="lg" className={BUTTON} onClick={() => window.history.back()}>
              <ArrowLeft aria-hidden="true" />
              {t`Înapoi`}
            </Button>
          ) : null}
        </>
      }
    />
  )
}

/**
 * Something that exists but could not be read, or a step that failed: the error page's torn character, which mends
 * while the retry is pointed at, the retry, and home. Never the transport's own message: `detail` is for a reason the
 * reader can act on.
 */
export function MapsFailedScene({
  title,
  lede,
  onRetry,
  retry,
  detail,
}: Readonly<{
  title: string
  /** By default: try again, or come back later. */
  lede?: string
  onRetry: () => void
  /** The action, when it is not a plain retry (another way out of the same failure). */
  retry?: { readonly label: string; readonly icon: ReactNode }
  detail?: ReactNode
}>) {
  const [mended, setMended] = useState(false)
  return (
    <ErrorScene
      fillScreen
      alert
      title={title}
      lede={lede ?? t`Something went wrong along the way. Try again; if it still fails, come back a little later.`}
      picture={<PageCharacter mood="torn" mended={mended} label={t`O filă desenată în pixeli, ruptă în două, care strânge ochii`} className={SCENE_PICTURE} />}
      actions={
        <>
          <Button
            size="lg"
            className={BUTTON}
            onClick={onRetry}
            onPointerEnter={() => setMended(true)}
            onPointerLeave={() => setMended(false)}
            onFocus={() => setMended(true)}
            onBlur={() => setMended(false)}
          >
            {retry ? retry.icon : <RefreshCcw aria-hidden="true" />}
            {retry ? retry.label : t`Try again`}
          </Button>
          <HomeButton variant="outline" />
        </>
      }
    >
      {detail ? <p className="mt-6 max-w-[46ch] text-sm text-muted-foreground [overflow-wrap:anywhere]">{detail}</p> : null}
    </ErrorScene>
  )
}
