import { useId } from 'react'
import { Trans } from '@lingui/react/macro'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { isSyntheticBrowser, sendFixture } from '../lib/umami-pilot'

import type { PilotChoices, PilotPurpose } from '@/lib/consent'

interface Props {
  readonly choices?: PilotChoices
  readonly change: (key: PilotPurpose, on: boolean) => void
  readonly advanced?: boolean
  readonly canTest?: boolean
}

export function UmamiPilotChoices({ choices, change, advanced, canTest }: Props) {
  const id = useId()
  const testing = isSyntheticBrowser()
  return (
    <fieldset className="mt-4 border-t pt-3">
      <legend className="pr-3 text-sm font-semibold"><Trans>Umami · test de dezvoltare</Trans></legend>
      <p className="text-sm text-muted-foreground">
        <Trans>Numai pentru teste cu date fictive. Vizitele obișnuite nu sunt înregistrate. Alegerile de test nu se aplică pe site-ul public.</Trans>
      </p>
      {(['pages', 'features'] as const).map(key => (
        <div key={key} className="flex items-center justify-between gap-3 border-b py-3">
          <label htmlFor={id + key} className="text-sm font-medium">
            {key === 'pages' ? <Trans>Pagini vizitate</Trans> : <Trans>Funcții folosite</Trans>}
            {advanced && <span className="block text-xs font-normal text-muted-foreground">
              {key === 'pages' ? <Trans>Simulează deschiderea unei pagini, fără adresă sau titlu.</Trans>
                : <Trans>Simulează o acțiune, fără căutări, filtre sau identificatori.</Trans>}
            </span>}
          </label>
          <Switch id={id + key} checked={choices?.[key] === true} disabled={!testing}
            onCheckedChange={on => change(key, on)} />
        </div>
      ))}
      <details className="py-2 text-sm text-muted-foreground" open={advanced || undefined}>
        <summary className="cursor-pointer font-medium"><Trans>Opțiuni indisponibile în acest test</Trans></summary>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li><Trans>Surse de trafic și campanii</Trans></li>
          <li><Trans>Performanța paginilor</Trans></li>
          <li><Trans>Hărți de clicuri și derulare</Trans></li>
          <li><Trans>Erori JavaScript în Umami</Trans></li>
          <li><Trans>Înregistrarea interacțiunilor (maximum 5 minute)</Trans></li>
          <li><Trans>Asocierea înregistrării cu erorile din Sentry</Trans></li>
        </ul>
      </details>
      {testing && advanced && (
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" disabled={!canTest || !choices?.pages} onClick={() => sendFixture('pages')}>
            <Trans>Simulează o vizită</Trans>
          </Button>
          <Button type="button" variant="outline" disabled={!canTest || !choices?.features} onClick={() => sendFixture('features')}>
            <Trans>Simulează o acțiune</Trans>
          </Button>
        </div>
      )}
    </fieldset>
  )
}
