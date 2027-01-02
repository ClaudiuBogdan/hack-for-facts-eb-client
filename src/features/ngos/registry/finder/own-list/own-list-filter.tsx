import { useRef, useState } from 'react'
import { plural, t } from '@lingui/core/macro'
import { formatNgoNumber } from '@/features/ngos/hub/ngo-format'
import { cn } from '@/lib/utils'
import { ACTIVE, CELL, Group, Row, TALL } from '../../components/filter-parts'
import type { FinderCounts } from '../finder-api'
import type { FinderQuery } from '../finder-search'
import { relationLabel } from '../finder-words'
import { relationsOf, type OwnList } from './own-list'
import { OwnListDialog } from './own-list-dialog'
import { readTable, type Table } from './read-list'

const HINT = 'text-xs leading-snug text-muted-foreground'
const BUTTON = cn(TALL, 'border px-3 text-sm font-medium hover:bg-muted')

/** „Lista mea" in the filter panel: the file to choose, then the relations to filter by and the way to delete the list. */
export function OwnListFilter({
  query,
  list,
  counts,
  edition,
  onChange,
  onSave,
  onDelete,
  onRefused,
}: {
  readonly query: FinderQuery
  readonly list: OwnList | null
  /** The selection's organisations by relation, where the API has counted them. */
  readonly counts: FinderCounts['relation']
  /** The register's export the page reads now. */
  readonly edition: string | null
  readonly onChange: (query: FinderQuery) => void
  readonly onSave: (list: OwnList) => boolean
  readonly onDelete: () => void
  readonly onRefused: () => void
}) {
  const picker = useRef<HTMLInputElement>(null)
  const chooser = useRef<HTMLButtonElement>(null)
  const [table, setTable] = useState<Table | null>(null)
  const [unread, setUnread] = useState(false)
  const choose = async (file: File) => {
    setUnread(false)
    try {
      setTable(await readTable(file))
    } catch {
      setUnread(true)
    }
  }
  const relations = relationsOf(list)
  const known = list?.groups.reduce((total, { codes }) => total + codes.length, 0) ?? 0
  return (
    <Group title={t`Lista mea`}>
      {list ? (
        <Row label={t`Relația`}>
          <div className="grid gap-1.5">
            {relations.map((relation) => {
              const picked = query.relation.some(({ id }) => id === relation.id)
              const count = counts?.find(({ value }) => value === relation.word)?.count
              return (
                <button
                  key={relation.id}
                  type="button"
                  aria-pressed={picked}
                  onClick={() => onChange({ ...query, relation: relations.filter(({ id }) => (id === relation.id ? !picked : query.relation.some((other) => other.id === id))) })}
                  className={cn(CELL, 'flex items-center justify-between gap-3 py-1.5 text-left leading-snug', picked && ACTIVE)}
                >
                  <span className="min-w-0 break-words">{relationLabel(relation)}</span>
                  {count === undefined ? null : <span className="text-xs font-normal tabular-nums text-muted-foreground">{formatNgoNumber(count)}</span>}
                </button>
              )
            })}
          </div>
        </Row>
      ) : null}
      <p className={HINT}>
        {list
          ? plural(known, {
              one: 'Un CIF găsit în registru. Lista stă doar în acest browser, până o ștergi.',
              few: '# CIF-uri găsite în registru. Lista stă doar în acest browser, până o ștergi.',
              other: '# de CIF-uri găsite în registru. Lista stă doar în acest browser, până o ștergi.',
            })
          : t`Alege un CSV cu CIF-urile membrilor sau partenerilor tăi, ca să filtrezi după relația cu ei. Fișierul rămâne pe computer: trimitem doar CIF-urile, fără să le păstrăm, iar etichetele numai când descarci CSV-ul.`}
      </p>
      {list?.edition && edition && list.edition !== edition ? (
        <p className="border-l-2 border-amber-600/60 pl-2.5 text-xs leading-snug">{t`Registrul are un export mai nou decât cel în care am căutat lista. Alege fișierul din nou, ca să le găsim și pe cele noi.`}</p>
      ) : null}
      {unread ? (
        <p role="alert" className="border-l-2 border-amber-600/60 pl-2.5 text-xs leading-snug">
          {t`Fișierul nu a putut fi citit. Salvează-l ca CSV și încearcă din nou.`}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <button ref={chooser} type="button" onClick={() => picker.current?.click()} className={BUTTON}>
          {list ? t`Alege alt fișier` : t`Alege fișierul`}
        </button>
        {list ? (
          <button type="button" onClick={onDelete} className={BUTTON}>
            {t`Șterge lista`}
          </button>
        ) : null}
      </div>
      <input
        ref={picker}
        type="file"
        accept=".csv,.tsv,.txt,text/csv"
        aria-label={t`Fișierul CSV cu lista`}
        className="hidden"
        onChange={(event) => {
          const file = event.currentTarget.files?.[0]
          // The same file can be chosen again after a change in it.
          event.currentTarget.value = ''
          if (file) void choose(file)
        }}
      />
      {table ? <OwnListDialog table={table} previous={list} edition={edition} onSave={onSave} onRefused={onRefused} onClose={() => setTable(null)} onClosed={() => chooser.current?.focus()} /> : null}
    </Group>
  )
}
