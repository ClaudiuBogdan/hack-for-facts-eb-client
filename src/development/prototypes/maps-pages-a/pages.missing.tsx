import { ArrowLeft } from 'lucide-react'
import { ErrorScene, SCENE_BUTTON, SCENE_PICTURE } from '@/components/errors/error-scene'
import { PageCharacter } from '@/components/errors/page-character'
import { Button } from '@/components/ui/button'
import { ProtoLink } from './pages.store'

/**
 * A map or a series that is not there for this reader (unknown, deleted, or someone else's and not public): the
 * site's 404 scene, whose one button leads to the right list, never home (R13-C1). No item bar above it: the bar's
 * way back and the scene's button would be two links to the same list, one above the other.
 */
export function MissingScreen({ kind }: Readonly<{ kind: 'map' | 'series' }>) {
  const isMap = kind === 'map'
  return (
    <ErrorScene
      caption="404"
      title={isMap ? 'Nu găsim harta aceasta' : 'Nu găsim seria aceasta'}
      lede={
        isMap
          ? 'Poate a fost ștearsă, sau e a altcuiva și nu e publică. Hărțile tale sunt toate în listă.'
          : 'Poate a fost ștearsă, sau e a altcuiva și nu e publică. Seriile tale, salvate și nesalvate, sunt toate în listă.'
      }
      picture={<PageCharacter mood="search" label="O filă desenată în pixeli care caută cu o lupă" className={SCENE_PICTURE} />}
      actions={
        <Button asChild size="lg" className={SCENE_BUTTON}>
          <ProtoLink to={isMap ? { screen: 'harti' } : { screen: 'serii' }}>
            <ArrowLeft aria-hidden="true" />
            {isMap ? 'Vezi hărțile tale' : 'Vezi seriile tale'}
          </ProtoLink>
        </Button>
      }
    />
  )
}
