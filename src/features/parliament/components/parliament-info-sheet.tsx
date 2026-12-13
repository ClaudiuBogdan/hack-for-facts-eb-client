import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { ExternalLink } from 'lucide-react'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { useParliamentLocale } from '../hooks/use-parliament-locale'
import { formatSyncDate } from '../lib/formatting'

type Props = {
  readonly open: boolean
  readonly onOpenChange: (open: boolean) => void
  readonly lastSyncedAt?: string
  readonly sources?: ReadonlyArray<string>
}

/** Methodology and sources — PNRR-style info panel */
export function ParliamentInfoSheet({
  open,
  onOpenChange,
  lastSyncedAt,
  sources = ['cdep.ro', 'senat.ro'],
}: Props) {
  const locale = useParliamentLocale()
  const synced = lastSyncedAt ? formatSyncDate(lastSyncedAt, locale) : undefined
  // „cdep.ro și senat.ro": the last two joined in the page's language.
  const head = sources.slice(0, -1).join(', ')
  const last = sources[sources.length - 1] ?? ''
  const sourceList = head ? t`${head} și ${last}` : last
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="overflow-y-auto sm:max-w-md">
        <SheetHeader>
          <SheetTitle>{t`Despre date`}</SheetTitle>
          <SheetDescription>
            {t`Surse, limitări și context pentru secțiunea Parlament.`}
          </SheetDescription>
        </SheetHeader>
        <div className="mt-6 space-y-4 text-sm leading-relaxed text-muted-foreground">
          {synced ? (
            <p>
              <Trans>
                Ultima sincronizare: <span className="text-foreground">{synced}</span>
              </Trans>
            </p>
          ) : null}
          <p>
            <Trans>
              Date agregate din {sourceList}. Verificați informațiile
              critice pe site-urile oficiale ale Camerei Deputaților și Senatului.
            </Trans>
          </p>
          <p>
            <Trans>
              Voturile individuale pot fi incomplete pentru ședințele cu vot
              secret sau când sursa oficială nu publică nominalizarea.
            </Trans>
          </p>
          <ul className="space-y-2 pt-2">
            <li>
              <a
                href="https://www.cdep.ro"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-foreground underline-offset-4 hover:underline"
              >
                {t`Camera Deputaților`}
                <ExternalLink className="h-3 w-3" aria-hidden />
              </a>
            </li>
            <li>
              <a
                href="https://www.senat.ro"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-foreground underline-offset-4 hover:underline"
              >
                {t`Senatul României`}
                <ExternalLink className="h-3 w-3" aria-hidden />
              </a>
            </li>
            <li>
              <a
                href="/national-budget/analytics?tip=ministere"
                className="text-foreground underline-offset-4 hover:underline"
              >
                {t`Bugetul instituțiilor parlamentare`}
              </a>
            </li>
          </ul>
        </div>
      </SheetContent>
    </Sheet>
  )
}
