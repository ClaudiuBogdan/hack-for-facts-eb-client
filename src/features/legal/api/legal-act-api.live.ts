import {
  legalActDetailSchema,
  type LegalActDetail,
  type LegalActStatus,
} from '@/schemas/legal'
import { noticePortal } from '../lib/act-notices'
import { mapRejectedBy, mapRepeal } from '../lib/act-repeal'
import { queryActs, REJECTED_FIELD, REPEAL_FIELD, WITHHELD_FIELD } from './act-fields'

/**
 * Live act-detail adapter — one `legalAct` round-trip for the whole page.
 *
 * Every block on `/legislation/acts/$actId` is a field on this single query, so
 * the page costs exactly one request no matter how much of the disclosure ladder
 * a given act populates.
 *
 * Node text is not requested because it does not exist: `LegalNode` serves
 * `charStart`/`charEnd` locators only (server SDL §3.4). See
 * `docs/design/legal/act-detail.md` §1.
 */
/**
 * The legal_v2 form fields (null on the legacy source; the SDL serves both).
 * Mirrored in the server's `legal-client-contract.test.ts`.
 */
const FORM_FIELDS = /* GraphQL */ `
        readable
        caveat
        portalLabelRaw
        portalLabelDate
        held
        formKey
        sourceUrl
`

const ACT_DETAIL_QUERY = /* GraphQL */ `
  query LegalActDetail(
    $actId: BigInt
    $citation: String
    $outFirst: Int!
    $inFirst: Int!
    $anchorsFirst: Int!
  ) {
    legalAct(actId: $actId, citation: $citation) {
      actId
      displayCitation
      actType
      actNumber
      actYear
      issuerSlug
      status
      statusEvidence
      ${REPEAL_FIELD}
      ${REJECTED_FIELD}
      ${WITHHELD_FIELD}
      entryIntoForce
      inDegree
      aliases
      amendedAfterPublication
      canonicalDocumentId
      dataSource
      bridgedFields
      newerNotAvailable
      defaultBasis
      defaultOrderReviewed
      latestAvailableDocumentId
      latestDocumentId
      notices {
        kind
        portalUrl
        pageId
        documentId
        newestListedDate
        newestListedLabel
        newerVersions
      }
      canonical {
        documentId
        versionKind
        versionDate
        den
        title
        issuerRaw
        publicationRaw
        firstPublicationDate
        extractionStatus
        compatibilityTier
        ${FORM_FIELDS}
      }
      summary {
        description
        plainLanguageSummary
        documentCategory
        domains
        affectedAudiences
        keywords
        keyDates
        penaltiesMentioned
        fiscalImpact
        confidence
      }
      timeline {
        kind
        effectiveDate
        label
        eventSource
        relatedActId
      }
      timelineComplete
      gazettePublications {
        moIssueId
        resolution
        matchedVia
        sourcePdfUrl
        issue {
          partCode
          issueNumber
          issueYear
          issueDate
        }
      }
      gazetteLink {
        proof
        issue {
          moIssueId
          partCode
          issueNumber
          issueYear
          issueDate
          pdfUrl
        }
      }
      outLinks: links(direction: OUT, first: $outFirst) {
        totalCount
        edges {
          relation
          resolution
          confidence
          targetRaw
          targetAct {
            actId
            displayCitation
            actType
            actNumber
            actYear
            issuerSlug
            status
            inDegree
          }
        }
      }
      inLinks: links(direction: IN, first: $inFirst) {
        totalCount
        edges {
          relation
          resolution
          confidence
          targetRaw
          sourceAct {
            actId
            displayCitation
            actType
            actNumber
            actYear
            issuerSlug
            status
            inDegree
          }
        }
      }
      incomingAnchors(first: $anchorsFirst) {
        totalCount
        edges {
          node {
            sourceDocumentId
            linkText
            targetFragment
            targetResolution
            sourceAct {
              actId
              displayCitation
              actType
              actNumber
              actYear
              issuerSlug
              status
              inDegree
            }
          }
        }
      }
      documents {
        documentId
        versionKind
        versionDate
        isCanonical
        title
        firstPublicationDate
        ${FORM_FIELDS}
        render {
          renderStatus
          chunkCount
        }
      }
    }
  }
`

/** GraphQL enum name → the kebab vocabulary the UI schema speaks. */
const STATUS_BY_ENUM: Record<string, LegalActStatus> = {
  IN_VIGOARE: 'in-vigoare',
  MODIFICAT: 'modificat',
  ABROGAT: 'abrogat',
  ABROGAT_PARTIAL: 'abrogat-partial',
  SUSPENDAT: 'suspendat',
  IESIT_DIN_VIGOARE: 'iesit-din-vigoare',
  NECUNOSCUT: 'necunoscut',
}

const RESOLUTIONS = new Set(['unique', 'cluster', 'unresolved', 'external'])

/**
 * Page sizes for the two graph directions.
 *
 * Outgoing runs generously because out-degree is small (26 on the Codul Fiscal)
 * and a page above the real count is what makes `totalCount` trustworthy.
 * Incoming stays short: the true total comes from `inDegree`, and nobody reads
 * 2.621 rows inline.
 */
const OUT_PAGE_SIZE = 60
const IN_PAGE_SIZE = 12
/** Anchors have a REAL totalCount server-side, so a short page is honest. */
const ANCHORS_PAGE_SIZE = 12

type RawAct = Record<string, unknown>

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : {}
}

function asString(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null
}

/** `LegalAct.gazetteLink` as a publication line; null without an issue or a proof. */
function mapGazetteLink(value: unknown): LegalActDetail['gazetteLink'] {
  const link = asRecord(value)
  const issue = asRecord(link.issue)
  const moIssueId = asString(issue.moIssueId)
  const proof = asString(link.proof)
  if (moIssueId === null || proof === null) return null
  return {
    moIssueId,
    partCode: asString(issue.partCode),
    issueNumber: typeof issue.issueNumber === 'number' ? issue.issueNumber : null,
    issueYear: typeof issue.issueYear === 'number' ? issue.issueYear : null,
    issueDate: asString(issue.issueDate),
    pdfUrl: asString(issue.pdfUrl),
    proof,
  }
}

function asBoolean(value: unknown): boolean | null {
  return typeof value === 'boolean' ? value : null
}

/** A number, or null when missing — never a confident zero. */
function asNullableInt(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.trunc(value)
    : null
}

/**
 * A confidence the UI is willing to render as a percentage.
 *
 * `formatLegalPercent` multiplies by 100, so a value on a 0–100 scale would
 * render "9.500%". Anything outside the unit interval is dropped rather than
 * reshaped — we do not know which scale it meant.
 */
function asUnitInterval(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 1
    ? value
    : null
}

function asStringArray(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((entry): entry is string => typeof entry === 'string')
    : []
}

/**
 * A served status maps to the UI vocabulary; a null one (legal_v2, act absent
 * from the previous corpus) stays null. An unrecognised enum value reads as
 * `necunoscut` — the server asserted a status we cannot name.
 */
function mapStatus(value: unknown): LegalActStatus | null {
  if (typeof value !== 'string') return null
  return STATUS_BY_ENUM[value] ?? 'necunoscut'
}

/** The legal_v2 form fields of a document expression (null on legacy). */
function mapFormFields(item: Record<string, unknown>) {
  return {
    readable: asBoolean(item.readable),
    caveat: asString(item.caveat),
    portalLabelRaw: asString(item.portalLabelRaw),
    portalLabelDate: asString(item.portalLabelDate),
    held: asBoolean(item.held),
    formKey: asString(item.formKey),
    sourceUrl: asString(item.sourceUrl),
  }
}

/** A served text, or null when it is missing, not a string, or blank (kept as served otherwise, never trimmed). */
function asText(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0 ? value : null
}

/**
 * The server's notices about the act's text, in the order served. An entry without a kind to name it is dropped (a
 * kind the page does not know is kept and shown generically); a list that is null or absent is none. The count is
 * kept only as a positive safe integer: a zero, a negative, a fraction or one beyond the safe integers is no count,
 * never printed and never a failed parse. The Portal address is guarded here, once (`noticePortal`): a rejected one is
 * stored as null, so it reaches neither the act's data serialized with the page nor the agents' tools.
 */
function mapNotices(value: unknown) {
  if (!Array.isArray(value)) return []
  return value.flatMap((entry) => {
    const item = asRecord(entry)
    const kind = asText(item.kind)
    if (kind === null) return []
    const count = item.newerVersions
    return [
      {
        kind,
        portalUrl: noticePortal({ portalUrl: asText(item.portalUrl) }),
        pageId: asText(item.pageId),
        documentId: asText(item.documentId),
        newestListedDate: asText(item.newestListedDate),
        newestListedLabel: asText(item.newestListedLabel),
        newerVersions: typeof count === 'number' && Number.isSafeInteger(count) && count > 0 ? count : null,
      },
    ]
  })
}

/** Old numeric Portal page id — the only id a Portal URL can be built from. */
const PORTAL_PAGE_ID = /^[1-9]\d*$/

/**
 * The canonical text's Portal page. legal_v2 serves it (`sourceUrl`); the
 * legacy source's page id IS the document id. A legal_v2 `f<form_id>` is not
 * a Portal page, so it never becomes a URL.
 */
function officialTextUrlOf(
  dataSource: 'legal' | 'legal_v2',
  canonicalDocumentId: string | null,
  canonicalSourceUrl: string | null,
): string | null {
  if (dataSource === 'legal_v2') return canonicalSourceUrl
  if (canonicalDocumentId === null || !PORTAL_PAGE_ID.test(canonicalDocumentId)) return null
  return `https://legislatie.just.ro/Public/DetaliiDocument/${canonicalDocumentId}`
}

function mapListItem(value: unknown) {
  const raw = asRecord(value)
  if (asString(raw.actId) === null) return null
  return {
    actId: String(raw.actId),
    displayCitation: asString(raw.displayCitation) ?? String(raw.actId),
    actType: asString(raw.actType) ?? '',
    actNumber: asString(raw.actNumber),
    actYear: typeof raw.actYear === 'number' ? raw.actYear : null,
    issuerSlug: asString(raw.issuerSlug),
    status: mapStatus(raw.status),
    inDegree: asNullableInt(raw.inDegree),
  }
}

/**
 * `key_dates` arrives as free-form JSON. Entries whose `date` is null are kept
 * — the model puts the date in the prose often enough that dropping them loses
 * real information (see `legalKeyDateSchema`).
 */
function mapKeyDates(value: unknown) {
  if (!Array.isArray(value)) return []
  return value.flatMap((entry) => {
    const raw = asRecord(entry)
    const description = asString(raw.description)
    if (description === null) return []
    return [{ date: asString(raw.date), description }]
  })
}

/**
 * @param pageSize the `first` we asked for — needed to tell a real total from a
 *   saturated one.
 * @param authoritativeTotal a count from elsewhere that is meant to be true
 *   (`inDegree` for the incoming direction). Preferred over the connection's
 *   own, but only while it agrees with what actually came back.
 */
function mapReferenceGroup(
  value: unknown,
  actKey: 'targetAct' | 'sourceAct',
  pageSize: number,
  authoritativeTotal?: number | null,
) {
  const raw = asRecord(value)
  const edges = Array.isArray(raw.edges) ? raw.edges : []
  const items = edges.map((edge) => {
    const entry = asRecord(edge)
    const resolution = asString(entry.resolution) ?? 'unresolved'
    return {
      relation: asString(entry.relation) ?? 'FACE_REFERIRE',
      resolution: (RESOLUTIONS.has(resolution)
        ? resolution
        : 'unresolved') as 'unique' | 'cluster' | 'unresolved' | 'external',
      confidence: typeof entry.confidence === 'number' ? entry.confidence : null,
      targetRaw: asString(entry.targetRaw),
      act: mapListItem(entry[actKey]),
    }
  })

  // An authoritative count still has to survive contact with the rows we got.
  // `inDegree` is a stored column and can lag the edge table, so a total below
  // what came back is not a total — it is a stale number that would render
  // "0 trimiteri" above a list of them. Disagreement means unknown.
  if (authoritativeTotal !== undefined && authoritativeTotal !== null) {
    const credible = authoritativeTotal >= items.length
    return {
      totalCount: credible ? authoritativeTotal : null,
      hasMore: credible ? items.length < authoritativeTotal : true,
      items,
    }
  }

  // `totalCount` is the page size, not a total (see `legalReferenceGroupSchema`).
  // A value below what we asked for is the real count; anything else — including
  // an absent field, which must not become a confident zero — is unknown.
  const reported = asNullableInt(raw.totalCount)
  if (reported === null) {
    return { totalCount: null, hasMore: items.length > 0, items }
  }

  const saturated = reported >= pageSize
  return {
    totalCount: saturated ? null : reported,
    hasMore: saturated,
    items,
  }
}

/**
 * Anchors arrive as a Relay connection with a REAL `totalCount` (SDL: "never
 * the page size"), so no saturation dance. A count below the rows that came
 * back, or a missing one, is UNKNOWN (null) — never the page length and never
 * a zero.
 */
function mapIncomingAnchors(value: unknown) {
  const raw = asRecord(value)
  const edges = Array.isArray(raw.edges) ? raw.edges : []
  const items = edges.map((edge) => {
    const node = asRecord(asRecord(edge).node)
    return {
      sourceDocumentId: String(node.sourceDocumentId ?? ''),
      linkText: asString(node.linkText),
      targetFragment: asString(node.targetFragment),
      targetResolution: asString(node.targetResolution),
      sourceAct: mapListItem(node.sourceAct),
    }
  })
  const reported = asNullableInt(raw.totalCount)
  return {
    totalCount: reported !== null && reported >= items.length ? reported : null,
    items,
  }
}

/** Status evidence counts; a missing blob (bridged and null) stays null. */
function mapStatusEvidence(value: unknown) {
  if (value === null || typeof value !== 'object') return null
  const evidence = asRecord(value)
  const count = (field: unknown) =>
    typeof field === 'number' && Number.isFinite(field) ? Math.trunc(field) : 0
  return {
    modifiedByCount: count(evidence.modified_by_count),
    contradictedAbrogations: count(evidence.contradicted_abrogations),
    abrogatedByCount: Array.isArray(evidence.abrogated_by) ? evidence.abrogated_by.length : 0,
    futureEventCount: Array.isArray(evidence.future_events) ? evidence.future_events.length : 0,
    signal: asString(evidence.signal),
  }
}

function mapAct(raw: RawAct): LegalActDetail {
  const canonical = raw.canonical ? asRecord(raw.canonical) : null
  const summary = raw.summary ? asRecord(raw.summary) : null
  const canonicalDocumentId = asString(raw.canonicalDocumentId)
  const dataSource = raw.dataSource === 'legal_v2' ? 'legal_v2' : 'legal'

  return legalActDetailSchema.parse({
    actId: String(raw.actId),
    displayCitation: asString(raw.displayCitation) ?? String(raw.actId),
    actType: asString(raw.actType) ?? '',
    actNumber: asString(raw.actNumber),
    actYear: typeof raw.actYear === 'number' ? raw.actYear : null,
    issuerSlug: asString(raw.issuerSlug),
    status: mapStatus(raw.status),
    statusEvidence: mapStatusEvidence(raw.statusEvidence),
    repeal: mapRepeal(raw.repeal),
    rejectedBy: mapRejectedBy(raw.rejectedBy),
    withheldReason: asString(raw.withheldReason),
    entryIntoForce: asString(raw.entryIntoForce),
    inDegree: asNullableInt(raw.inDegree),
    aliases: asStringArray(raw.aliases),
    amendedAfterPublication: asNullableInt(raw.amendedAfterPublication),
    dataSource,
    bridgedFields: asStringArray(raw.bridgedFields),
    newerNotAvailable: asNullableInt(raw.newerNotAvailable),
    defaultBasis: asString(raw.defaultBasis),
    defaultOrderReviewed: asBoolean(raw.defaultOrderReviewed),
    latestAvailableDocumentId: asString(raw.latestAvailableDocumentId),
    latestDocumentId: asString(raw.latestDocumentId),
    notices: mapNotices(raw.notices),
    canonical: canonical
      ? {
          documentId: String(canonical.documentId ?? ''),
          versionKind: asString(canonical.versionKind) ?? 'original',
          versionDate: asString(canonical.versionDate),
          den: asString(canonical.den),
          title: asString(canonical.title),
          issuerRaw: asString(canonical.issuerRaw),
          publicationRaw: asString(canonical.publicationRaw),
          firstPublicationDate: asString(canonical.firstPublicationDate),
          extractionStatus: asString(canonical.extractionStatus),
          compatibilityTier: asString(canonical.compatibilityTier),
          ...mapFormFields(canonical),
        }
      : null,
    summary: summary
      ? {
          description: asString(summary.description),
          plainLanguageSummary: asString(summary.plainLanguageSummary),
          documentCategory: asString(summary.documentCategory),
          domains: asStringArray(summary.domains),
          affectedAudiences: asStringArray(summary.affectedAudiences),
          keywords: asStringArray(summary.keywords),
          keyDates: mapKeyDates(summary.keyDates),
          penaltiesMentioned:
            typeof summary.penaltiesMentioned === 'boolean'
              ? summary.penaltiesMentioned
              : null,
          fiscalImpact: asString(summary.fiscalImpact),
          confidence: asUnitInterval(summary.confidence),
        }
      : null,
    // links, incomingAnchors and timeline are nullable on the server: null
    // means "not available for this act" (legal_v2, an act the previous
    // corpus does not hold) and stays null.
    timeline: !Array.isArray(raw.timeline) ? null : raw.timeline.map((entry) => {
      const item = asRecord(entry)
      return {
        kind: asString(item.kind) ?? 'status_event',
        effectiveDate: asString(item.effectiveDate),
        label: asString(item.label) ?? '',
        eventSource: asString(item.eventSource),
        relatedActId: item.relatedActId ? String(item.relatedActId) : null,
      }
    }),
    // I-20 (server c5af08d3). A missing value is UNKNOWN, not complete: on
    // legal_v2 an act the previous corpus does not hold has no history to
    // vouch for, and an empty list must not read as a complete one.
    timelineComplete: asBoolean(raw.timelineComplete),
    gazettePublications: (Array.isArray(raw.gazettePublications)
      ? raw.gazettePublications
      : []
    ).map((entry) => {
      const item = asRecord(entry)
      const issue = asRecord(item.issue)
      return {
        moIssueId: asString(item.moIssueId),
        partCode: asString(issue.partCode),
        issueNumber: typeof issue.issueNumber === 'number' ? issue.issueNumber : null,
        issueYear: typeof issue.issueYear === 'number' ? issue.issueYear : null,
        issueDate: asString(issue.issueDate),
        pdfUrl: asString(item.sourcePdfUrl),
        resolution: asString(item.resolution),
        matchedVia: asString(item.matchedVia),
      }
    }),
    gazetteLink: mapGazetteLink(raw.gazetteLink),
    outLinks:
      raw.outLinks == null ? null : mapReferenceGroup(raw.outLinks, 'targetAct', OUT_PAGE_SIZE),
    // `inDegree` is stored on the act row and is the real incoming total, so it
    // overrides the connection's saturating count — but a missing one stays
    // missing rather than collapsing to an authoritative zero.
    inLinks:
      raw.inLinks == null
        ? null
        : mapReferenceGroup(raw.inLinks, 'sourceAct', IN_PAGE_SIZE, asNullableInt(raw.inDegree)),
    incomingAnchors:
      raw.incomingAnchors == null ? null : mapIncomingAnchors(raw.incomingAnchors),
    documents: (Array.isArray(raw.documents) ? raw.documents : []).map((entry) => {
      const item = asRecord(entry)
      const render = item.render ? asRecord(item.render) : null
      return {
        documentId: String(item.documentId ?? ''),
        versionKind: asString(item.versionKind) ?? 'original',
        versionDate: asString(item.versionDate),
        isCanonical: item.isCanonical === true,
        title: asString(item.title),
        firstPublicationDate: asString(item.firstPublicationDate),
        ...mapFormFields(item),
        render: render
          ? {
              renderStatus: asString(render.renderStatus) ?? 'content_unavailable',
              chunkCount: asNullableInt(render.chunkCount),
            }
          : null,
      }
    }),
    officialTextUrl: officialTextUrlOf(
      dataSource,
      canonicalDocumentId,
      canonical ? asString(canonical.sourceUrl) : null,
    ),
  })
}

/**
 * Fetch one act by numeric id. Returns `null` only when the API says the act does not exist (`legalAct: null`); an
 * answer without the field is no answer and throws, so an incomplete response never becomes a 404.
 */
export async function fetchLegalActDetailLive(
  actId: string,
  signal?: AbortSignal,
): Promise<LegalActDetail | null> {
  const data = await queryActs<{ legalAct?: RawAct | null }>(
    ACT_DETAIL_QUERY,
    {
      actId,
      outFirst: OUT_PAGE_SIZE,
      inFirst: IN_PAGE_SIZE,
      anchorsFirst: ANCHORS_PAGE_SIZE,
    },
    { operationName: 'legalAct', auth: 'none', signal },
  )

  if (data.legalAct === undefined) throw new Error('The act answer carries no legalAct field')
  if (data.legalAct === null) return null
  return mapAct(data.legalAct)
}
