import { Plural, Trans } from '@lingui/react/macro'
import { Link } from '@tanstack/react-router'
import { NO_CODE } from '@/lib/classification-tree-types'
import { useLinkLanguage } from '@/lib/hooks/use-link-language'
import type { ClassificationEntry, ClassificationHierarchy, ClassificationType } from '@/types/classification-explorer'
import { useClassificationData } from './hooks/useClassificationData'
import { useClassificationHierarchy } from './hooks/useClassificationHierarchy'

/** More codes than this are counted, and the first of them named. */
const CODES_NAMED = 6

type ClassificationShortTextProps = {
  readonly type: ClassificationType
  readonly code: string
  /** The code's place in the lists; null for a code they do not hold. */
  readonly hierarchy: ClassificationHierarchy | null
  /** The code's own page says beside this what the code belongs to and what it contains. */
  readonly isOnItsPage?: boolean
}

/**
 * What the official lists say of a code, and nothing else: its number and name, its classification, what it belongs to
 * and what it contains. A code that no list names has its number alone.
 */
export function ClassificationShortText({ type, code, hierarchy, isOnItsPage = false }: ClassificationShortTextProps) {
  // Two names of the economic list repeat their number („70.  cheltuieli de capital …").
  const name = hierarchy?.node.name.replace(`${code}. `, '')
  const parent = hierarchy?.parents[hierarchy.parents.length - 1]
  const children = hierarchy?.children ?? []
  const Heading = isOnItsPage ? 'h1' : 'h3'
  return (
    <div className="space-y-3">
      <Heading className={`flex items-baseline gap-3 font-semibold leading-tight tracking-tight ${isOnItsPage ? 'text-2xl' : 'text-lg'}`}>
        <span className="font-mono font-bold">{code}</span>
        {name ? <> {name}</> : null}
      </Heading>
      {name && code !== NO_CODE ? (
        <>
          <p>
            <ItsList type={type} code={code} />
          </p>
          {isOnItsPage ? null : (
            <>
              {parent?.name ? (
                <p>
                  <Trans>
                    Face parte din <CodeLink type={type} node={parent} />.
                  </Trans>
                </p>
              ) : null}
              {children.length > 0 ? <Contents type={type} nodes={children} /> : null}
            </>
          )}
        </>
      ) : null}
    </div>
  )
}

/** The same for a place without the lists, the info window: it reads them, and suspends until the site's own are here. */
export function ClassificationShortTextOfCode({ type, code }: { readonly type: ClassificationType; readonly code: string }) {
  const { treeData } = useClassificationData(type)
  return <ClassificationShortText type={type} code={code} hierarchy={useClassificationHierarchy(treeData, code)} />
}

/** The functional list files revenue under 01–49 and spending from 50 on; the economic one holds spending alone. */
function ItsList({ type, code }: { readonly type: ClassificationType; readonly code: string }) {
  if (type === 'economic') return <Trans>Cod din clasificația economică a bugetelor publice.</Trans>
  if (Number(code.slice(0, 2)) < 50) return <Trans>Cod din clasificația funcțională a bugetelor publice, la venituri.</Trans>
  return <Trans>Cod din clasificația funcțională a bugetelor publice, la cheltuieli.</Trans>
}

/** The codes under this one; of many, the first. The window's own button leads to the page that has them all. */
function Contents({ type, nodes }: { readonly type: ClassificationType; readonly nodes: readonly ClassificationEntry[] }) {
  const count = nodes.length
  const areAllNamed = count <= CODES_NAMED
  return (
    <div className="space-y-2">
      <p>
        {areAllNamed ? (
          <Trans>Cuprinde:</Trans>
        ) : (
          <Trans>
            Cuprinde <Plural value={count} few="# coduri" other="# de coduri" />. Primele sunt:
          </Trans>
        )}
      </p>
      <ul className="space-y-1">
        {(areAllNamed ? nodes : nodes.slice(0, CODES_NAMED - 1)).map((node) => (
          <li key={node.code}>
            <CodeLink type={type} node={node} />
          </li>
        ))}
      </ul>
    </div>
  )
}

function CodeLink({ type, node: { code, name } }: { readonly type: ClassificationType; readonly node: ClassificationEntry }) {
  const language = useLinkLanguage()
  return (
    <Link to={`/classifications/${type}/${code}` as string} search={language as never} className="underline decoration-muted-foreground/50 underline-offset-4 hover:decoration-foreground">
      <span className="font-mono">{code}</span>
      {name ? ` ${name}` : null}
    </Link>
  )
}
