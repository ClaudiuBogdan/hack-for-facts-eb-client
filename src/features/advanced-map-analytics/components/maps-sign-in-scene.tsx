import { Link } from '@tanstack/react-router'
import { LogIn, Map } from 'lucide-react'
import { t } from '@lingui/core/macro'
import { ErrorScene, SCENE_BUTTON, SCENE_PICTURE } from '@/components/errors/error-scene'
import { PageCharacter } from '@/components/errors/page-character'
import { Button } from '@/components/ui/button'
import { AuthSignInButton } from '@/lib/auth'
import { useMapsLangSearch } from '@/features/maps-hub/navigation/maps-search'

/**
 * The wall in front of a reader's own maps and data series: what signing in gives them, sign-in (back to this very
 * page), and the public map for a reader who only came to look.
 */
export function MapsSignInScene({ title, lede }: Readonly<{ title: string; lede: string }>) {
  const lang = useMapsLangSearch()
  return (
    <ErrorScene
      fillScreen
      caption={t`Your maps`}
      title={title}
      lede={lede}
      picture={<PageCharacter mood="key" label={t`A page drawn in pixels, holding up a key`} className={SCENE_PICTURE} />}
      actions={
        <>
          <AuthSignInButton>
            <Button size="lg" className={SCENE_BUTTON}>
              <LogIn aria-hidden="true" />
              {t`Sign in`}
            </Button>
          </AuthSignInButton>
          <Button asChild variant="outline" size="lg" className={SCENE_BUTTON}>
            <Link to="/map" search={lang}>
              <Map aria-hidden="true" />
              {t`See the local budgets map`}
            </Link>
          </Button>
        </>
      }
    />
  )
}
