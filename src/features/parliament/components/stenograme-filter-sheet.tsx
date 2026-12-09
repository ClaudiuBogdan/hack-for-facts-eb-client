import { useState } from 'react'
import { t } from '@lingui/core/macro'
import { Trans, useLingui } from '@lingui/react/macro'
import { CELL, Chip, FIELD, Group, Notice, OPTION, Options, Row, SHEET_CLOSE, TALL } from '@/components/filters/filter-sheet/filter-sheet-parts'
import { useActiveOption } from '@/components/filters/filter-sheet/use-active-option'
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet'
import { useIsMobile } from '@/hooks/use-mobile'
import { useDebouncedValue } from '@/lib/hooks/useDebouncedValue'
import { cn } from '@/lib/utils'
import type { ParliamentSpeechesSearch } from '@/schemas/parliament'
import type { StenogramePerson } from '../api/stenograme-speaker-api'
import { useStenogrameSpeakerSearch } from '../hooks/use-stenograme-lists'
import type { StenogrameModel } from '../hooks/use-stenograme-model'
import { stenogramAvailabilityLabel } from '../lib/stenogram-presentation'
import { describeMandates, STENOGRAME_CAMERAS, STENOGRAME_CAMERA_LABEL } from '../lib/stenograme-labels'
import { StenogrameSpeakerName, StenogrameYearSelect } from './stenograme-controls'

/**
 * Every filter of the Stenograme list, in the analysis pages' sheet: from the right on a wide screen, from the
 * bottom on a phone. A change applies at once (the address is the state).
 */

type Availability = NonNullable<ParliamentSpeechesSearch['disponibilitate']>
const AVAILABILITIES: readonly Availability[] = ['COMPLETE', 'PARTIAL', 'SOURCE_ONLY']

/** The speaker, found as a person across every legislature (the members directory has the latest one only). */
function SpeakerField({ model }: { readonly model: StenogrameModel }) {
  const [text, setText] = useState('')
  const term = useDebouncedValue(text.trim(), 300)
  const searching = term.length >= 2
  const { data, isLoading, isError, isPlaceholderData, refetch } = useStenogrameSpeakerSearch(term)
  const people: readonly StenogramePerson[] = searching ? (data ?? []) : []
  const active = useActiveOption(people.map((person) => person.personId))
  const pick = (person: StenogramePerson | undefined) => {
    // The address takes a person's id as a number (digits only); the API's ids are digits.
    const personId = person ? Number(person.personId) : Number.NaN
    if (!Number.isSafeInteger(personId) || personId <= 0) return
    setText('')
    model.commit({ persoana: personId, vorbitor: undefined })
  }

  if (model.speaker.kind !== 'none') {
    return (
      <Chip label={t`vorbitorul`} onClear={() => model.commit({ vorbitor: undefined, persoana: undefined })}>
        <span className="min-w-0 truncate text-sm font-medium">
          <StenogrameSpeakerName model={model} />
        </span>
      </Chip>
    )
  }
  return (
    <>
      <input
        {...active.input(searching)}
        value={text}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => active.onKeyDown(event, (index) => pick(people[index]))}
        placeholder={t`Nume: Popescu`}
        aria-label={t`Vorbitor`}
        autoComplete="off"
        className={FIELD}
      />
      {searching ? (
        <Options
          id={active.listId}
          label={t`Parlamentari`}
          notices={
            isLoading ? (
              <Notice kind="loading">{t`Se caută…`}</Notice>
            ) : isError ? (
              <Notice kind="failed" onRetry={() => void refetch()}>
                {t`Căutarea nu a mers.`}
              </Notice>
            ) : people.length === 0 && !isPlaceholderData ? (
              <Notice kind="empty">{t`Niciun parlamentar pentru „${term}”.`}</Notice>
            ) : null
          }
        >
          {people.map((person, index) => (
            <button
              key={person.personId}
              type="button"
              {...active.option(index)}
              onClick={() => pick(person)}
              className={cn(OPTION, 'h-auto flex-col items-start justify-center gap-0 py-1.5')}
            >
              <span className="min-w-0 truncate">{person.name}</span>
              <span className="text-xs text-muted-foreground">{describeMandates(person.mandates)}</span>
            </button>
          ))}
        </Options>
      ) : null}
      <p className="text-xs leading-relaxed text-muted-foreground">
        <Trans>Căutarea cuprinde toate legislaturile; un vorbitor aduce intervențiile din toate mandatele lui.</Trans>
      </p>
    </>
  )
}

function Cells<K extends string>({
  options,
  value,
  onChange,
}: {
  readonly options: readonly { readonly key: K; readonly label: string }[]
  readonly value: K | undefined
  readonly onChange: (key: K | undefined) => void
}) {
  return (
    <div className="grid grid-cols-1 gap-1.5">
      {options.map((option) => (
        <button
          key={option.key}
          type="button"
          aria-pressed={value === option.key}
          onClick={() => onChange(value === option.key ? undefined : option.key)}
          className={cn(CELL, 'w-full text-left', value === option.key && 'border-primary bg-primary/5 font-semibold')}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}

export function StenogrameFilterSheet({ model, open, onOpenChange }: { readonly model: StenogrameModel; readonly open: boolean; readonly onOpenChange: (open: boolean) => void }) {
  const { i18n } = useLingui()
  const phone = useIsMobile()
  const { search, view, commit } = model
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side={phone ? 'bottom' : 'right'}
        onOpenAutoFocus={(event) => event.preventDefault()}
        closeClassName={SHEET_CLOSE}
        className={cn('flex flex-col gap-0 p-0', phone ? 'max-h-[90vh] rounded-t-2xl' : 'w-full sm:max-w-sm')}
      >
        <div className="flex items-baseline gap-2 border-b px-4 py-3">
          <SheetTitle className="text-base font-semibold">
            <Trans>Filtre</Trans>
          </SheetTitle>
          {model.activeCount > 0 ? <span className="bg-primary px-1.5 text-xs tabular-nums text-primary-foreground">{model.activeCount}</span> : null}
        </div>
        <div className="min-h-0 flex-1 divide-y overflow-y-auto px-4 py-4">
          <Group title={t`Cine`}>
            <Row label={t`Vorbitor`}>
              <SpeakerField model={model} />
            </Row>
          </Group>
          <Group title={t`Unde`}>
            <Row label={t`Camera`}>
              <Cells
                options={STENOGRAME_CAMERAS.map((camera) => ({ key: camera, label: i18n._(STENOGRAME_CAMERA_LABEL[camera]) }))}
                value={search.camera}
                onChange={(camera) => commit({ camera })}
              />
            </Row>
          </Group>
          <Group title={t`Când`}>
            {model.yearApplies ? (
              <Row label={t`Anul`}>
                <StenogrameYearSelect model={model} />
              </Row>
            ) : null}
            <Row label={t`De la`}>
              <input
                type="date"
                aria-label={t`De la`}
                value={search.from ?? ''}
                max={search.to ?? undefined}
                onChange={(event) => commit({ from: event.target.value || undefined })}
                className={FIELD}
              />
            </Row>
            <Row label={t`Până la`}>
              <input
                type="date"
                aria-label={t`Până la`}
                value={search.to ?? ''}
                min={search.from ?? undefined}
                onChange={(event) => commit({ to: event.target.value || undefined })}
                className={FIELD}
              />
            </Row>
            <p className="text-xs leading-relaxed text-muted-foreground">
              {view === 'sedinte'
                ? t`Fără interval, lista arată toate ședințele, cele mai recente primele. Un interval are întâietate față de an.`
                : t`Fără vorbitor sau interval, lista arată anul ales. Căutarea în textul integral cere un vorbitor sau un interval de cel mult 3 luni.`}
            </p>
          </Group>
          {/* The availability describes a sitting's capture, so it exists on the sittings view only. */}
          {view === 'sedinte' ? (
            <Group title={t`Ce se poate citi`}>
              <Row label={t`Text`}>
                <Cells
                  options={AVAILABILITIES.map((availability) => ({ key: availability, label: stenogramAvailabilityLabel(availability) }))}
                  value={search.disponibilitate}
                  onChange={(disponibilitate) => commit({ disponibilitate })}
                />
              </Row>
              <p className="text-xs leading-relaxed text-muted-foreground">
                <Trans>„Doar linkul oficial”: păstrăm ședința și adresa ei la sursă, dar textul dezbaterii nu este servit aici. Nu înseamnă că ședința nu a avut loc.</Trans>
              </p>
            </Group>
          ) : null}
        </div>
        <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-2 border-t px-4 py-3">
          <button
            type="button"
            onClick={model.clearAll}
            disabled={model.activeCount === 0 && !model.q}
            className={cn(TALL, 'border px-3 text-sm hover:bg-muted disabled:opacity-40')}
          >
            <Trans>Șterge tot</Trans>
          </button>
          <button type="button" onClick={() => onOpenChange(false)} className={cn(TALL, 'bg-primary px-3 text-sm font-medium text-primary-foreground hover:bg-primary/90')}>
            <Trans>Arată lista</Trans>
          </button>
        </div>
      </SheetContent>
    </Sheet>
  )
}
