/**
 * Map raw GraphQL parliament responses onto the UI's `Parliament*` schema types.
 *
 * The GraphQL surface is DB-native and narrower than the mock fixtures: it has
 * no group colour, no member contact/photo, no bill `billType`/`currentLocation`
 * column, and no per-bill passage timeline. Where the UI needs those, we derive
 * them deterministically (title heuristics, event timelines, the static colour
 * map) and default the rest. We never fabricate data that would mislead — a
 * defaulted field is either UI decoration (colour) or a clearly-empty list.
 */
import {
  ParliamentBillDetailSchema,
  ParliamentBillSummarySchema,
  ParliamentChamberSchema,
  ParliamentCommitteeDetailSchema,
  ParliamentCommitteeDocumentPageSchema,
  ParliamentCommitteeSchema,
  ParliamentDataFreshnessSchema,
  ParliamentGroupSchema,
  ParliamentGroupCohesionSchema,
  ParliamentMemberSchema,
  MemberQuestionKindSchema,
  ParliamentMemberProfileSchema,
  ParliamentMemberInitiativesListSchema,
  ParliamentMemberVoteActivitySchema,
  ParliamentMemberVotingHistorySchema,
  ParliamentMemberSpeechesHistorySchema,
  ParliamentMemberSpeechActivitySchema,
  ParliamentBillActivitySchema,
  ParliamentVoteActivitySchema,
  ParliamentVoteDetailSchema,
  ParliamentVoteSummarySchema,
  type BillCurrentLocation,
  type BillType,
  type MemberVoteChoice,
  type MemberWrittenQuestion,
  type ParliamentAiBillMetadata,
  type ParliamentAiControlItemMetadata,
  type ParliamentBillDetail,
  type ParliamentBillLawMilestone,
  type ParliamentBillInitiatorClassification,
  type ParliamentBillProcedure,
  type ParliamentBillRelatedVote,
  type ParliamentBillSourceLink,
  type ParliamentBillSummary,
  type ParliamentBillStepLink,
  type ParliamentBillTimelineStep,
  type ParliamentChamber,
  type ParliamentCommittee,
  type ParliamentCommitteeDetail,
  type ParliamentCommitteeDocumentPage,
  type ParliamentCommitteeMembership,
  type ParliamentDataFreshness,
  type ParliamentGroup,
  type ParliamentGroupCohesion,
  type ParliamentMember,
  type ParliamentMemberProfile,
  type ParliamentMemberInitiativesList,
  type ParliamentMemberVoteActivity,
  type ParliamentMemberVotingHistory,
  type ParliamentMemberSpeechesHistory,
  type ParliamentMemberSpeechActivity,
  type ParliamentBillActivity,
  type ParliamentVoteActivity,
  type ParliamentVoteDetail,
  type ParliamentVoteSummary,
  type ParliamentVotePositionStatus,
  type VoteChamber,
  type VoteKind,
  VoteKindSchema,
  type VoteOutcome,
} from "@/schemas/parliament";
import {
  deriveGroupId,
  fromGraphqlChamber,
  fromGraphqlVoteChamber,
  type GraphqlChamber,
} from "./parliament-translate";
import { currentBillText } from "../../lib/bill-current-text";
import { resolveGroupColor } from "../../lib/group-colors";
import { foldSlug, foldText } from "../../lib/text-fold";
import type {
  RawParliamentAiBillMetadata,
  RawParliamentAiControlItemMetadata,
  RawParliamentBallot,
  RawParliamentBillDetail,
  RawParliamentBillEvent,
  RawParliamentBillSummary,
  RawParliamentCommittee,
  RawParliamentCommitteeDetail,
  RawParliamentCommitteeDocument,
  RawParliamentCommitteeMembership,
  RawParliamentGroup,
  RawParliamentGroupCohesion,
  RawParliamentInitiative,
  RawParliamentMember,
  RawParliamentMemberVote,
  RawParliamentMemberVoteActivity,
  RawParliamentMemberSpeech,
  RawParliamentMemberSpeechActivity,
  RawParliamentTally,
  RawParliamentBillActivity,
  RawParliamentVoteActivity,
  RawParliamentVoteDetail,
  RawParliamentVoteListNode,
} from "./parliament-queries";
import { canonicalPointers } from "./parliament-speeches-mappers";
import { primeMemberJudet, primeVoteSummary } from "./vote-summary-cache";

// ── primitives ────────────────────────────────────────────────────────────

/**
 * Placeholders for a value the source did not serve. They stay Romanian in the record (the search-engine head and
 * the sorts read them) and each comes with a `…Missing` flag, so a page prints its own words instead.
 */
const UNTITLED = "(fără titlu)";
const UNKNOWN_NAME = "Necunoscut";

function num(value: number | null | undefined): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

/** GraphQL `Date` (`YYYY-MM-DD`) → an ISO timestamp the UI date formatters use. */
function toIsoDate(value: string | null | undefined, fallback: string): string {
  const trimmed = value?.trim();
  if (!trimmed) return fallback;
  // Already a full timestamp.
  if (trimmed.includes("T")) return trimmed;
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return `${trimmed}T00:00:00+03:00`;
  return trimmed;
}

/**
 * A vote's date as the API serves it, or `null` when it serves none. Never a stand-in: the 1 January 1970 this used
 * to get printed as a real day (Step 2, 9 Dec 2026).
 */
function toVoteDate(value: string | null | undefined): string | null {
  return value?.trim() ? toIsoDate(value, "") : null;
}

/** Newest first; a vote with no served date after every dated one, in the order it came. */
function byVoteDateDesc(a: { readonly heldAt: string | null }, b: { readonly heldAt: string | null }): number {
  if (a.heldAt === null || b.heldAt === null) return a.heldAt === b.heldAt ? 0 : a.heldAt === null ? 1 : -1;
  return new Date(b.heldAt).getTime() - new Date(a.heldAt).getTime();
}

const TALLY_RELATIONS = new Set(["for_exceeds_against", "for_does_not_exceed_against"] as const);
type TallyRelation = "for_exceeds_against" | "for_does_not_exceed_against";
function isTallyRelation(value: unknown): value is TallyRelation {
  return TALLY_RELATIONS.has(value as TallyRelation);
}

const VOTE_CHOICE_MAP: Record<string, MemberVoteChoice> = {
  pentru: "pentru",
  impotriva: "impotriva",
  abtinere: "abtinere",
  nu_a_votat: "nu_a_votat",
};
function toVoteChoice(
  value: string | null | undefined,
): MemberVoteChoice | undefined {
  return value ? VOTE_CHOICE_MAP[value] : undefined;
}

const POSITION_STATUSES = new Set<ParliamentVotePositionStatus>([
  "confirmed",
  "conflicting_choice",
  "unknown_marker",
  "identity_conflict",
]);
function toPositionStatus(value: string): ParliamentVotePositionStatus {
  return POSITION_STATUSES.has(value as ParliamentVotePositionStatus)
    ? (value as ParliamentVotePositionStatus)
    : "unknown_marker";
}

function toObservedChoices(values: readonly string[]): MemberVoteChoice[] {
  return values
    .map((value) => VOTE_CHOICE_MAP[value])
    .filter((value): value is MemberVoteChoice => value !== undefined);
}

/**
 * `outcome` is SERVER-DEPRECATED and misnamed: the loader computes it as
 * (pentru > impotriva) and the chambers publish no outcome word at all. It is
 * therefore a statement about two counts, NOT about the bill — on a rejection
 * motion it inverts (2,995 of 3,009 divisions the data calls `final_rejection`
 * arrive here as "adoptat").
 *
 * We still map it, because it is what the field returns, but the LABELS below
 * now describe the division's tally instead of claiming the bill's fate. Whether
 * the bill was adopted or rejected is a different question, answered by
 * `voteLinks.role` — see `isFinalBillVote`.
 */
function toOutcome(
  value: string | null | undefined,
  tally?: { pentru?: number | null; impotriva?: number | null },
): VoteOutcome {
  // A TIE is neither side. The server derives outcome as (pentru > impotriva),
  // which is false on equal counts, so 21 tied divisions arrived as "respins"
  // and were badged "Majoritate împotrivă" — a statement the counts contradict.
  const pentru = tally?.pentru;
  const impotriva = tally?.impotriva;
  if (
    typeof pentru === "number" &&
    typeof impotriva === "number" &&
    pentru === impotriva
  ) {
    return "egalitate";
  }
  if (value === "respins") return "respins";
  if (value === "adoptat") return "adoptat";
  // No published tally — say so. Defaulting to "adoptat" invented a result for
  // 202 divisions.
  return "necunoscut";
}

/** The mark of a vote whose counts the source did not publish: its zeroes are ours. */
function missingTally(tally: RawParliamentTally): { readonly tallyMissing?: true } {
  return tally.pentru == null || tally.impotriva == null ? { tallyMissing: true } : {};
}

const OUTCOME_LABEL: Record<VoteOutcome, string> = {
  // Literally true of every row, including the 202 with no published tally and
  // the rejection motions the old wording described backwards.
  adoptat: "Mai multe voturi „pentru” decât „împotrivă”",
  respins: "Mai multe voturi „împotrivă” decât „pentru”",
  egalitate: "Voturi „pentru” și „împotrivă” în număr egal",
  necunoscut: "Rezultatul votului nu a fost publicat",
};

// ── groups ──────────────────────────────────────────────────────────────────

export function mapGroup(raw: RawParliamentGroup): ParliamentGroup {
  const chamber = fromGraphqlChamber(raw.chamber) ?? "camera";
  return ParliamentGroupSchema.parse({
    groupId: raw.groupId,
    name: raw.name,
    shortName: raw.name,
    chamber,
    memberCount: num(raw.memberCount),
    color: resolveGroupColor({ groupId: raw.groupId, name: raw.name }),
  });
}

/**
 * Cohesion row → domain. Null stays ABSENT rather than becoming 0: a group with
 * no ballots in the window has an unknown split, and printing "0% pentru" would
 * state something the source never said.
 */
export function mapGroupCohesion(
  raw: RawParliamentGroupCohesion,
): ParliamentGroupCohesion {
  return ParliamentGroupCohesionSchema.parse({
    groupName: raw.groupName,
    ...(raw.forPct === null ? {} : { forPct: raw.forPct }),
    ...(raw.againstPct === null ? {} : { againstPct: raw.againstPct }),
    ...(raw.abstainPct === null ? {} : { abstainPct: raw.abstainPct }),
    ...(raw.absentPct === null ? {} : { absentPct: raw.absentPct }),
    ...(raw.conflictingPct === null
      ? {}
      : { conflictingPct: raw.conflictingPct }),
    ...(raw.unknownPct === null ? {} : { unknownPct: raw.unknownPct }),
    ...(raw.cohesionIndex === null ? {} : { cohesionIndex: raw.cohesionIndex }),
    ...(raw.voteCount === null ? {} : { voteCount: raw.voteCount }),
  });
}

// ── members ───────────────────────────────────────────────────────────────

/**
 * Split `fullName` ("Abrudean Mircea") into last/first. Romanian parliamentary
 * listings put the family name first; we treat the first token as the surname
 * and the remainder as given names. Good enough for display; the UI mostly uses
 * the recombined `formatMemberName`.
 */
function splitFullName(fullName: string | null | undefined): {
  firstName: string;
  lastName: string;
} {
  const name = fullName?.trim() ?? "";
  if (!name) return { firstName: "", lastName: "" };
  const tokens = name.split(/\s+/);
  if (tokens.length === 1) return { firstName: "", lastName: tokens[0]! };
  return { lastName: tokens[0]!, firstName: tokens.slice(1).join(" ") };
}

export function mapMember(raw: RawParliamentMember): ParliamentMember {
  const gqlChamber = (raw.chamber ?? "camera_deputatilor") as GraphqlChamber;
  const chamber: ParliamentChamber =
    fromGraphqlChamber(raw.chamber) ?? "camera";
  const { firstName, lastName } = splitFullName(raw.fullName);
  const constituency = raw.constituencyName?.trim() ?? "";

  // The official cdep/senat profile page (`profileUrl`) → `contact.website`, and
  // the official CV PDF (`cvPdfUrl`) → `contact.cvUrl`, so the contact tab
  // renders them. Only valid http(s) URLs are kept (the schema requires `.url()`).
  const contact = buildMemberContact(raw);

  // Committee memberships are requested only by the single-member query; the
  // list/roster shapes leave them undefined → an empty (omitted) committees list.
  const committees = raw.committeeMemberships?.map(mapCommitteeMembership);

  return ParliamentMemberSchema.parse({
    memberId: raw.mandateKey,
    firstName,
    lastName,
    chamber,
    groupId: deriveGroupId(raw.groupName, gqlChamber),
    groupName: raw.groupName ?? "",
    judetSlug: constituency ? foldSlug(constituency) : "",
    judetName: constituency,
    ...(contact ? { contact } : {}),
    ...(committees && committees.length > 0 ? { committees } : {}),
    // SC-1 seat lifecycle — carried through so the UI can tell a SITTING member
    // apart from a historical mandate row instead of presenting both as
    // "reprezentantul tău".
    ...(raw.isCurrent === undefined ? {} : { isCurrent: raw.isCurrent }),
    ...(raw.mandateEndDate ? { mandateEndDate: raw.mandateEndDate } : {}),
    ...(raw.mandateEndReason ? { mandateEndReason: raw.mandateEndReason } : {}),
    // mandate dates / role / photo are not on the live surface.
  });
}

function httpUrl(value: string | null | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed && /^https?:\/\//i.test(trimmed) ? trimmed : undefined;
}

function buildMemberContact(
  raw: RawParliamentMember,
): { website?: string; cvUrl?: string } | undefined {
  const website = httpUrl(raw.profileUrl);
  const cvUrl = httpUrl(raw.cvPdfUrl);
  if (!website && !cvUrl) return undefined;
  return {
    ...(website ? { website } : {}),
    ...(cvUrl ? { cvUrl } : {}),
  };
}

// ── committees ────────────────────────────────────────────────────────────

/** Map one committee↔member link (populated from either the member or the
 * committee side; keys are opaque and pass through untouched). */
export function mapCommitteeMembership(
  raw: RawParliamentCommitteeMembership,
): ParliamentCommitteeMembership {
  return {
    membershipKey: raw.membershipKey,
    ...(raw.committee
      ? {
          committee: {
            committeeKey: raw.committee.committeeKey,
            name: raw.committee.name,
            ...(raw.committee.chamber
              ? { chamber: raw.committee.chamber }
              : {}),
            ...(raw.committee.sourceUrl
              ? { sourceUrl: raw.committee.sourceUrl }
              : {}),
          },
        }
      : {}),
    ...(raw.member
      ? {
          member: {
            ...(raw.member.mandateKey
              ? { mandateKey: raw.member.mandateKey }
              : {}),
            ...(raw.member.fullName ? { fullName: raw.member.fullName } : {}),
            ...(raw.member.chamber ? { chamber: raw.member.chamber } : {}),
            ...(raw.member.groupName
              ? { groupName: raw.member.groupName }
              : {}),
          },
        }
      : {}),
    ...(raw.role ? { role: raw.role } : {}),
    ...(raw.joinedDate ? { joinedDate: raw.joinedDate } : {}),
    ...(raw.leftDate ? { leftDate: raw.leftDate } : {}),
    ...(raw.isBureau != null ? { isBureau: raw.isBureau } : {}),
    sourceUrl: raw.sourceUrl,
  };
}

export function mapCommittee(raw: RawParliamentCommittee): ParliamentCommittee {
  return ParliamentCommitteeSchema.parse({
    committeeKey: raw.committeeKey,
    chamber: raw.chamber,
    name: raw.name,
    ...(raw.legislature ? { legislature: raw.legislature } : {}),
    ...(raw.committeeType ? { committeeType: raw.committeeType } : {}),
    sourceUrl: raw.sourceUrl,
  });
}

/**
 * Committee documents → the UI page shape.
 *
 * `sourceUrl` is NOT NULL on the server and is the row's only guaranteed link,
 * so a row whose sourceUrl does not survive `absoluteUrl` is DROPPED rather than
 * served: the UI schema requires a URL there, and a failed `.url()` throws inside
 * `.parse` and blanks the section — the same trap the bill documents mapper
 * documents. `documentUrl` may legitimately be absent; that is a render branch,
 * not a reason to drop the row.
 */
export function mapCommitteeDocuments(
  raw: RawParliamentCommitteeDocument[],
  total: number,
  pageInfo: { hasNextPage: boolean; endCursor: string | null },
): ParliamentCommitteeDocumentPage {
  return ParliamentCommitteeDocumentPageSchema.parse({
    documents: raw.flatMap((d) => {
      const sourceUrl = absoluteUrl(d.sourceUrl);
      if (!sourceUrl) return [];
      const documentUrl = absoluteUrl(d.documentUrl);
      const publishedAt = calendarDate(d.docDate);
      return [
        {
          documentId: d.committeeDocumentKey,
          ...(d.title ? { title: d.title } : {}),
          // Absent on every Senate row by server policy — never inferred here.
          ...(d.docType ? { docType: d.docType } : {}),
          ...(publishedAt ? { publishedAt } : {}),
          ...(documentUrl ? { documentUrl } : {}),
          sourceUrl,
          ...(d.billKey ? { billKey: d.billKey } : {}),
        },
      ];
    }),
    total,
    hasNextPage: pageInfo.hasNextPage,
    endCursor: pageInfo.endCursor,
  });
}

export function mapCommitteeDetail(
  raw: RawParliamentCommitteeDetail,
): ParliamentCommitteeDetail {
  return ParliamentCommitteeDetailSchema.parse({
    committeeKey: raw.committeeKey,
    chamber: raw.chamber,
    name: raw.name,
    ...(raw.legislature ? { legislature: raw.legislature } : {}),
    ...(raw.committeeType ? { committeeType: raw.committeeType } : {}),
    sourceUrl: raw.sourceUrl,
    members: raw.members.map(mapCommitteeMembership),
    linkedBills: raw.linkedBills.map((b) => ({ ...mapBillSummary(b), status: b.status })),
    linkedBillsTotal: num(raw.linkedBillsTotal),
    meetingsCount: num(raw.meetingsCount),
  });
}

// ── data freshness ──────────────────────────────────────────────────────────

export function mapDataFreshness(raw: {
  latestVoteDate: string | null;
  lastLoadedAt: string | null;
}): ParliamentDataFreshness {
  return ParliamentDataFreshnessSchema.parse({
    ...(raw.latestVoteDate ? { latestVoteDate: raw.latestVoteDate } : {}),
    ...(raw.lastLoadedAt ? { lastLoadedAt: raw.lastLoadedAt } : {}),
  });
}

// ── AI metadata ─────────────────────────────────────────────────────────────

/**
 * A moment as the database prints it (`2026-06-20 22:53:03.478+00`), in the form every browser reads: Safari takes
 * neither the space nor an offset without minutes. `undefined` for none, or for what is not a date.
 */
function postgresInstant(value: string | null): string | undefined {
  const iso = value?.trim().replace(" ", "T").replace(/([+-]\d{2})$/, "$1:00");
  return iso && !Number.isNaN(new Date(iso).getTime()) ? iso : undefined;
}

export function mapBillAiMetadata(
  raw: RawParliamentAiBillMetadata,
): ParliamentAiBillMetadata {
  return {
    ...(raw.summary ? { summary: raw.summary } : {}),
    ...(raw.topic ? { topic: raw.topic } : {}),
    domains: raw.domains,
    keywords: raw.keywords,
    valueClass: raw.valueClass,
    model: raw.model,
    generatedAt: postgresInstant(raw.sourceUpdatedAt),
    trustClass: raw.trustClass,
    privacyClass: raw.privacyClass,
  };
}

export function mapControlItemAiMetadata(
  raw: RawParliamentAiControlItemMetadata,
): ParliamentAiControlItemMetadata {
  return {
    ...(raw.summary ? { summary: raw.summary } : {}),
    policyDomains: raw.policyDomains,
    issueTypes: raw.issueTypes,
    ...(raw.urgency ? { urgency: raw.urgency } : {}),
    keywords: raw.keywords,
    model: raw.model,
    generatedAt: postgresInstant(raw.sourceUpdatedAt),
    trustClass: raw.trustClass,
    privacyClass: raw.privacyClass,
  };
}

// ── votes ───────────────────────────────────────────────────────────────────

function isVoteKind(value: unknown): value is VoteKind {
  return VoteKindSchema.safeParse(value).success;
}

function mapVoteSummaryCommon(
  raw: RawParliamentVoteListNode | RawParliamentVoteDetail,
): ParliamentVoteSummary {
  // Vote-grain translation: joint sittings stay `comun` instead of collapsing
  // into `camera`, so mixed lists can badge them as what they are.
  const chamber = fromGraphqlVoteChamber(raw.chamber) ?? "camera";
  const outcome = toOutcome(raw.outcome, raw.tally);
  return ParliamentVoteSummarySchema.parse({
    voteId: raw.voteKey,
    chamber,
    // Blank-safe: the server nulls an empty label, but a whitespace-only one
    // would still render as a heading the chamber never printed.
    ...(raw.voteSubject?.trim() ? { voteSubject: raw.voteSubject.trim() } : {}),
    // Open vocabulary, closed rendering: a bucket the server adds later arrives
    // as a string this client has no label for, and is dropped rather than
    // printed raw. A missing chip beats "chamber_decision" in the UI.
    ...(isVoteKind(raw.kind) ? { kind: raw.kind } : {}),
    // The Romanian placeholder stays in `title` (search-engine head, sorting); the flag lets a page print its own.
    title: raw.title ?? UNTITLED,
    ...(raw.title == null ? { titleMissing: true } : {}),
    heldAt: toVoteDate(raw.voteDate),
    // Carried VERBATIM. `heldAt` is parsed out of this string's date prefix, so
    // it holds no time of day; this is the chamber's own clock and the only
    // place it exists. Trimmed but never re-parsed or re-formatted.
    ...(raw.voteDateTimeText?.trim()
      ? { heldAtSourceText: raw.voteDateTimeText.trim() }
      : {}),
    // The counts' own relation (for > against, or not), null when the source
    // published no counts. Not a verdict on any bill.
    ...(isTallyRelation(raw.tallyRelation) ? { tallyRelation: raw.tallyRelation } : {}),
    voteType: "deschis",
    outcome,
    outcomeLabel: OUTCOME_LABEL[outcome],
    tally: {
      pentru: num(raw.tally.pentru),
      impotriva: num(raw.tally.impotriva),
      abtinere: num(raw.tally.abtinere),
      nuAVotat: num(raw.tally.nuAVotat),
    },
    ...missingTally(raw.tally),
    relatedBillId: raw.billKey ?? undefined,
    ...(httpUrl(raw.sourceUrl) ? { sourceUrl: httpUrl(raw.sourceUrl) } : {}),
  });
}

/** Map a vote list node to the UI list-item shape. */
export function mapVoteListItem(
  raw: RawParliamentVoteListNode,
): ParliamentVoteSummary {
  const summary = mapVoteSummaryCommon(raw);
  primeVoteSummary(summary);
  return summary;
}

export function mapVoteDetail(
  raw: RawParliamentVoteDetail,
): ParliamentVoteDetail {
  const summary = mapVoteSummaryCommon(raw);
  primeVoteSummary(summary);
  const gqlChamber = (raw.chamber ?? "camera_deputatilor") as GraphqlChamber;

  const groupBreakdown = raw.groupBreakdown.map((g) => ({
    groupId: deriveGroupId(g.groupName, gqlChamber),
    groupName: g.groupName ?? UNKNOWN_NAME,
    ...(g.groupName == null ? { groupNameMissing: true } : {}),
    pentru: num(g.pentru),
    impotriva: num(g.impotriva),
    abtinere: num(g.abtinere),
    nuAVotat: num(g.nuAVotat),
    conflicting: num(g.conflicting),
    unknown: num(g.unknown),
  }));

  const memberVotes = raw.ballots.edges.map(({ node }) =>
    mapBallot(node, gqlChamber),
  );

  // Only RESOLVED edges. An unresolved link is the resolver's candidate, not the
  // source's statement, and the same filter guards the bill surface.
  const billLinks = (raw.voteLinks ?? [])
    .filter((l) => l.resolutionStatus === "linked" && l.billKey !== null)
    .map((l) => ({
      billId: l.billKey ?? "",
      ...(formatBillReference(l.bill, summary.chamber)
        ? { billNumber: formatBillReference(l.bill, summary.chamber) }
        : {}),
      ...(l.bill?.title?.trim() ? { billTitle: l.bill.title.trim() } : {}),
      ...(l.role ? { role: l.role } : {}),
      ...(l.bill?.dossierBillKeys ? { dossierBillIds: l.bill.dossierBillKeys } : {}),
    }));

  return ParliamentVoteDetailSchema.parse({
    ...summary,
    // W1.3 contract — detail only. The vote LIST node does not carry these, so
    // the shared summary mapper must not reference them: a list card shows no
    // bill assertion of its own, and adding them there would be a wider cutover
    // than this slice, not a free win.
    ...(raw.resolutionStatus ? { resolutionStatus: raw.resolutionStatus } : {}),
    ...(raw.resolutionMethod ? { resolutionMethod: raw.resolutionMethod } : {}),
    // `heldAtSourceText` comes with the summary (the list reads it too).
    billLinks,
    groupBreakdown,
    ...(raw.tallyMismatch ? { tallyMismatch: true } : {}),
    memberVotes,
  });
}

type BillRegistration = Pick<RawParliamentBillSummary, "plxNumber" | "plxYear" | "senateNumber" | "senateYear">;

/**
 * A bill's complete references. The Senate's own record holds its number bare ("337"), the Chamber's record of the
 * same bill holds it with the L ("L337"): one L is printed either way.
 */
function billReferences(bill: BillRegistration): { readonly plx?: string; readonly senate?: string } {
  return {
    ...(bill.plxNumber && bill.plxYear ? { plx: `PL-x ${bill.plxNumber}/${bill.plxYear}` } : {}),
    ...(bill.senateNumber && bill.senateYear ? { senate: `L${bill.senateNumber.replace(/^L/iu, "")}/${bill.senateYear}` } : {}),
  };
}

/**
 * The reference the VOTING chamber itself uses for a bill — "PL-x 518/2026" in
 * the Chamber, "L334/2026" in the Senate.
 *
 * Chamber-preferred, not PL-x-preferred: 1,500 linked Senate rows carry BOTH
 * references, and always printing the CDep form put a number the Senate never
 * used on a Senate division — beside a Senate tally, under a Senate breadcrumb.
 *
 * Both halves must be present to print one: "PL-x 518/" is not a reference any
 * source published. Undefined where neither pair is complete, and the caller
 * falls back to the title.
 */
function formatBillReference(
  bill: BillRegistration | null | undefined,
  chamber: VoteChamber,
): string | undefined {
  if (!bill) return undefined;
  const { plx, senate } = billReferences(bill);
  return chamber === "senat" ? (senate ?? plx) : (plx ?? senate);
}

/**
 * Map one source ballot row.
 *
 * `mandateKey` is nullable BY DESIGN: the resolver leaves a ballot unmatched
 * (rather than mis-assigning it) when the raw member name is ambiguous. The old
 * code substituted `row-<rowIndex>` so every ballot looked resolved, and the UI
 * then linked those rows to `/parlament/membri/row-12` — a page that cannot
 * exist. We now leave `memberId` absent and carry a render-only `ballotKey`.
 */
function mapBallot(raw: RawParliamentBallot, chamber: GraphqlChamber) {
  // Prime the member→județ cache from the resolved member's constituency so the
  // vote-detail județ column (sync `getMemberJudetMap()`) is populated.
  if (raw.mandateKey) primeMemberJudet(raw.mandateKey, raw.constituencyName);
  const choice = toVoteChoice(raw.choice);
  return {
    ballotKey: raw.positionKey,
    ...(raw.mandateKey ? { memberId: raw.mandateKey } : {}),
    memberName: raw.memberName ?? UNKNOWN_NAME,
    ...(raw.memberName == null ? { memberNameMissing: true } : {}),
    groupId: deriveGroupId(raw.groupName, chamber),
    groupName: raw.groupName ?? UNKNOWN_NAME,
    ...(raw.groupName == null ? { groupNameMissing: true } : {}),
    ...(choice ? { choice } : {}),
    positionStatus: toPositionStatus(raw.positionStatus),
    observationCount: raw.observationCount,
    observedChoices: toObservedChoices(raw.observedChoices),
    ...(raw.mandateKey && raw.constituencyName?.trim() ? { judet: raw.constituencyName.trim() } : {}),
  };
}

// ── member voting history ─────────────────────────────────────────────────

export function mapMemberVotingHistory(
  memberId: string,
  votes: RawParliamentMemberVote[],
  total: number,
  pageInfo: { hasNextPage: boolean; endCursor: string | null },
): ParliamentMemberVotingHistory {
  return ParliamentMemberVotingHistorySchema.parse({
    memberId,
    total,
    hasNextPage: pageInfo.hasNextPage,
    endCursor: pageInfo.endCursor,
    votes: votes.map((v) => {
      const choice = toVoteChoice(v.choice);
      return {
        positionKey: v.positionKey,
        voteId: v.voteKey,
        chamber: fromGraphqlChamber(v.chamber) ?? "camera",
        title: v.title ?? UNTITLED,
        ...(v.title == null ? { titleMissing: true } : {}),
        heldAt: toVoteDate(v.voteDate),
        ...(choice ? { choice } : {}),
        positionStatus: toPositionStatus(v.positionStatus),
        observationCount: v.observationCount,
        observedChoices: toObservedChoices(v.observedChoices),
        outcome: toOutcome(v.outcome),
      };
    }),
  });
}

// ── member vote activity (heatmap) ──────────────────────────────────────────

export function mapMemberVoteActivity(
  raw: RawParliamentMemberVoteActivity,
): ParliamentMemberVoteActivity {
  return ParliamentMemberVoteActivitySchema.parse({
    year: raw.year,
    availableYears: raw.availableYears,
    days: raw.days.map((d) => ({
      date: d.date,
      total: num(d.total),
      pentru: num(d.pentru),
      impotriva: num(d.impotriva),
      abtinere: num(d.abtinere),
      nuAVotat: num(d.nuAVotat),
      conflicting: num(d.conflicting),
      unknown: num(d.unknown),
    })),
  });
}

/** Institution-wide per-day vote volume (the hub heatmap). */
export function mapParliamentVoteActivity(
  raw: RawParliamentVoteActivity,
): ParliamentVoteActivity {
  return ParliamentVoteActivitySchema.parse({
    year: raw.year,
    availableYears: raw.availableYears,
    days: raw.days.map((d) => ({
      date: d.date,
      total: num(d.total),
      camera: num(d.camera),
      senat: num(d.senat),
      comun: num(d.comun),
    })),
    coverage: raw.coverage ?? [],
  });
}

/** Institution-wide per-day legislative activity (the hub bills heatmap). */
export function mapParliamentBillActivity(
  raw: RawParliamentBillActivity,
): ParliamentBillActivity {
  return ParliamentBillActivitySchema.parse({
    year: raw.year,
    availableYears: raw.availableYears,
    days: raw.days.map((d) => ({ date: d.date, total: num(d.total) })),
  });
}

// ── member speeches (interventii) ───────────────────────────────────────────

/** Null → undefined; also collapses whitespace-only strings so `.optional()`
 * fields drop cleanly (a Senate summary is sometimes just a stray space). */
function optText(value: string | null | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

export function mapMemberSpeeches(
  memberId: string,
  edges: { cursor: string; node: RawParliamentMemberSpeech }[],
  total: number,
  pageInfo: { hasNextPage: boolean; endCursor: string | null },
): ParliamentMemberSpeechesHistory {
  return ParliamentMemberSpeechesHistorySchema.parse({
    memberId,
    total: num(total),
    hasNextPage: pageInfo.hasNextPage,
    endCursor: pageInfo.endCursor,
    speeches: edges.map(({ node }) => ({
      speechKey: node.speechKey,
      // A date-only source value; keep as `YYYY-MM-DD`. Empty when the source
      // row has no date (rare — the mandate index carries spoken_at).
      spokenAt: node.spokenAt ? node.spokenAt.slice(0, 10) : "",
      title: optText(node.title),
      summary: optText(node.summary),
      chamber: optText(node.chamber),
      sourceUrl: optText(node.sourceUrl),
      sourceUrlKind: optText(node.sourceUrlKind),
      // Keep the transcript's internal whitespace; only null → undefined.
      fullText: node.fullText ?? undefined,
      // Canonical pointers — the same guard the global list uses: a sitting
      // link is only offered for a row that is canonical AND names its sitting.
      ...canonicalPointers(node),
    })),
  });
}

export function mapMemberSpeechActivity(
  raw: RawParliamentMemberSpeechActivity,
): ParliamentMemberSpeechActivity {
  return ParliamentMemberSpeechActivitySchema.parse({
    year: raw.year,
    availableYears: raw.availableYears,
    days: raw.days.map((d) => ({
      date: d.date,
      total: num(d.total),
      proprie: num(d.proprie),
      comun: num(d.comun),
    })),
  });
}

// ── bills ─────────────────────────────────────────────────────────────────

/**
 * Classify the UI `billType` from the source `billType` string (the server's
 * `procedure.tip_initiativa`, e.g. "Proiect de Lege pentru aprobarea O.U.G…"),
 * falling back to the title. The INITIATIVE-TYPE PREFIX is what classifies:
 *  - "Propunere legislativă" → MP/citizen initiative (`parlamentar`);
 *  - "Proiect de Lege"       → government project (`guvern`) — even when its
 *    SUBJECT is approving an OUG ("…pentru aprobarea O.U.G…"), the initiative is
 *    still a government project, so the OUG check must NOT win over the prefix;
 *  - a bare "Ordonanţă"/"OUG" initiative → `ordonanta`.
 */
function classifyBillTypeFromText(
  serverBillType: string | null | undefined,
  title: string | null | undefined,
): BillType {
  const t = (serverBillType?.trim() || title || "").toLowerCase();
  if (
    t.startsWith("propunere legislativ") ||
    t.includes("cetăţeni") ||
    t.includes("cetateni")
  ) {
    return "parlamentar";
  }
  if (t.startsWith("proiect de lege")) return "guvern";
  // ANCHORED to the leading form: the act IS an ordinance, as opposed to a law
  // that merely mentions one. This used to be an `includes`, which matched any
  // bill AMENDING or APPROVING an ordinance — 120 of the 121 rows it caught in
  // the live corpus — and labelled each of them "Ordonanță de urgență".
  if (
    t.startsWith("ordonanţ") ||
    t.startsWith("ordonant") ||
    t.startsWith("o.u.g") ||
    t.startsWith("oug")
  ) {
    return "ordonanta";
  }
  return "guvern";
}

/**
 * ONE classification of who initiated a bill, from the better of two producers.
 *
 * The server derives `initiatorType` from the bill's own INITIATORS LIST
 * (`initiators:guvern` when the Government is on it, `initiators:members` when
 * only MPs are) — evidence about the actual initiator, served on the same type
 * so a reader can check it. `classifyBillTypeFromText` reads the initiative-type
 * PREFIX, and where the source printed no `tip_initiativa` it falls through to a
 * bare `guvern` default that is a guess, not a reading.
 *
 * Measured on all 41,990 live bills (2026-08-05): the two disagree outright on
 * 350, and preferring the evidence moves exactly those rows and no others.
 *
 * WHERE THE TEXT RULE GOES WRONG, precisely — not, as I first wrote, by running
 * out of things to read. Only 7 of the 350 hit the bare default. The other 343
 * had a title the rule DID read and misread: 250 titles beginning "Proiect de
 * lege…" that the initiators list says are parliamentary, 91 that also mention
 * "cetăţeni", and 2 more. The prefix describes the DOCUMENT; the initiators
 * list is evidence about the ACTOR, and only the second answers the question.
 *
 * Checked outside the database, per the AGENTS.md rule: cdep.ro prints "5
 * deputati+senatori" for senat:804-2007 (the text rule said guvern) and
 * "Initiator: Guvern" for senat:372-2001 (it said parlamentar). The evidence
 * wins in both directions.
 *
 * THE `ordonanta` CARVE-OUT, and why it is narrow rather than absent. The
 * question is whether the act IS an ordinance or is a LAW ABOUT one, and the
 * text rule could not tell the difference: it fired on "ordonanţ" appearing
 * ANYWHERE, so a bill titled "Lege pentru aprobarea Ordonanţei Guvernului nr.
 * X" was labelled "Ordonanță de urgență". Measured over all 41,990 bills, 121
 * reach that branch and only ONE — senat:195-1995, "Ordonanţa de urgenţă a
 * Guvernului nr. 3/1995…", confirmed on senat.ro — actually leads with the
 * ordinance form. The other 120 are laws.
 *
 * So the branch is ANCHORED to the leading form (see
 * `classifyBillTypeFromText`), and the carve-out applies only to what survives
 * it. A genuine ordinance keeps `ordonanta`, which the server's two-value
 * classification cannot express; the 120 laws take the server's answer.
 *
 * I got this wrong twice before landing here, in both directions, and each time
 * by generalising from a handful of rows ordered by key instead of classifying
 * the whole population. The counts above are the whole population.
 *
 * Bills with no server classification (22,706) keep the text rule, except where
 * the page itself lists members as initiators: those are never the Government's
 * (PARL-EBJ4; the Chamber prints "Proiect de Lege" on members' bills too).
 */
function classifyBillType(raw: BillSummarySource): BillType {
  if (raw.initiators?.length) return "parlamentar";
  const fromText = classifyBillTypeFromText(raw.billType, raw.title);
  // Only reachable now for a title that LEADS with the ordinance form, i.e. one
  // bill in the live corpus. "More specific and true" beats "less specific and
  // also true": an OUG is a government act, but saying so loses what it is.
  if (fromText === "ordonanta") return fromText;
  if (raw.initiatorType === "government") return "guvern";
  if (raw.initiatorType === "parliamentary") return "parlamentar";
  return fromText;
}

/**
 * Derive `currentLocation` from finalisation + the most recent event text. A
 * bill with a `finalLawNumber` is promulgated; otherwise we scan the latest
 * event for terminal keywords (respins/retras/promulgare), defaulting to the
 * originating chamber. Best-effort — surfaced as derived state, not a column.
 */
function deriveCurrentLocation(
  raw: RawParliamentBillSummary,
  events: readonly RawParliamentBillEvent[] | undefined,
  originating: ParliamentChamber,
): BillCurrentLocation {
  if (raw.finalLawNumber) return "promulgat";
  const latest = lastEventText(events);
  if (latest.includes("respins")) return "respins";
  if (latest.includes("retras") || latest.includes("restituit"))
    return "retras";
  if (
    latest.includes("clasat") ||
    latest.includes("încetat") ||
    latest.includes("incetat")
  ) {
    return "clasat";
  }
  if (latest.includes("mediere")) return "mediere";
  if (
    latest.includes("promulgare") ||
    latest.includes("preşedinte") ||
    latest.includes("presedinte")
  ) {
    return "presedinte";
  }
  if (latest.includes("senat")) return "senat";
  if (latest.includes("camera")) return "camera";
  return originating;
}

function lastEventText(
  events: readonly RawParliamentBillEvent[] | undefined,
): string {
  if (!events || events.length === 0) return "";
  const dated = [...events].sort((a, b) => {
    const da = a.eventDate ?? "";
    const db = b.eventDate ?? "";
    return da < db ? 1 : da > db ? -1 : b.position - a.position;
  });
  return (dated[0]?.description ?? "").toLowerCase();
}

/**
 * Originating chamber: a bill with only a senate number originates in the
 * Senate; otherwise (plx present) the Chamber of Deputies. Diaspora/edge cases
 * default to camera.
 */
function deriveOriginatingChamber(
  raw: RawParliamentBillSummary,
): ParliamentChamber {
  if (raw.senateNumber && !raw.plxNumber) return "senat";
  return "camera";
}

const LOCATION_LABEL: Record<BillCurrentLocation, string> = {
  camera: "La Camera Deputaților",
  senat: "La Senat",
  mediere: "Comisie de mediere",
  presedinte: "La promulgare",
  promulgat: "Promulgat",
  respins: "Respins",
  retras: "Retras",
  clasat: "Clasat",
};

function billNumber(raw: RawParliamentBillSummary): string {
  if (raw.plxNumber) return `PL-x ${raw.plxNumber}/${raw.plxYear ?? ""}`.trim();
  if (raw.senateNumber)
    return `L ${raw.senateNumber.replace(/^L/iu, "")}/${raw.senateYear ?? ""}`.trim();
  return raw.billKey;
}

function billYear(raw: RawParliamentBillSummary): number {
  return raw.plxYear ?? raw.senateYear ?? new Date().getFullYear();
}

/** A bill's summary fields; a bill read on its own page also brings its listed initiators. */
type BillSummarySource = RawParliamentBillSummary & Partial<Pick<RawParliamentBillDetail, "initiators">>;

export function mapBillSummary(
  raw: BillSummarySource,
  events?: readonly RawParliamentBillEvent[],
): ParliamentBillSummary {
  const originatingChamber = deriveOriginatingChamber(raw);
  const currentLocation = deriveCurrentLocation(
    raw,
    events,
    originatingChamber,
  );

  // Prefer the server's source-stored status string for the current-stage label;
  // fall back to the derived-location label when the source carries none. The
  // fallback is Romanian (the search-engine head reads it); the flag lets a page
  // print the location in its own language.
  const statusText = raw.statusText?.trim();
  const stageLabel = statusText || LOCATION_LABEL[currentLocation];

  // The day of the last published step. The bills LIST carries no events, so
  // it is the server's `lastEventDate` (which also drives the default
  // last_event_date-desc sort); a detail page also has the events array.
  // A bill the source dated nowhere has NO date: absent, never 1 January of its
  // year, which read the same as a real 1 January (9 Dec 2026).
  // `renderableDate`, not `toIsoDate`: this value goes straight to a date
  // formatter, and `toIsoDate` passes through what it does not recognise, so an
  // unparseable source value used to raise `RangeError: Invalid time value`
  // mid-render. An unusable date is treated as no date.
  const lastUpdatedAt =
    renderableDate(raw.lastEventDate) ??
    (events && events.length > 0 ? latestEventDate(events) : null) ??
    undefined;

  const { plx, senate } = billReferences(raw);
  const references = [plx, senate].filter((reference) => reference !== undefined);

  return ParliamentBillSummarySchema.parse({
    billId: raw.billKey,
    number: billNumber(raw),
    ...(references.length > 0 ? { references } : {}),
    title: raw.title ?? UNTITLED,
    ...(raw.title == null ? { titleMissing: true } : {}),
    billType: classifyBillType(raw),
    originatingChamber,
    currentLocation,
    currentStageLabel: stageLabel,
    ...(statusText ? {} : { currentStageLabelIsFallback: true }),
    ...(lastUpdatedAt ? { lastUpdatedAt } : {}),
    legislatureId: String(billYear(raw)),
    // Prose the source printed, passed through verbatim. Blank-safe: the server
    // nulls an empty string, but a whitespace-only one would still render as an
    // empty line the source never wrote.
    ...(raw.lastEventDescription?.trim()
      ? { lastEventDescription: raw.lastEventDescription.trim() }
      : {}),
    ...(raw.objectOfRegulation?.trim()
      ? { objectOfRegulation: raw.objectOfRegulation.trim() }
      : {}),
  });
}

function latestEventDate(
  events: readonly RawParliamentBillEvent[],
): string | null {
  let max: string | null = null;
  for (const e of events) {
    if (e.eventDate && (!max || e.eventDate > max)) max = e.eventDate;
  }
  // Guarded for the same reason as `lastUpdatedAt`: this feeds a formatter, and
  // an event date the source wrote in an unexpected shape must degrade to "we
  // do not have one" rather than throw during render.
  return max ? (renderableDate(max) ?? null) : null;
}

export function mapBillRelatedVotes(
  raw: RawParliamentBillDetail,
): ParliamentBillRelatedVote[] {
  // Prime the vote-summary cache from the full related-vote payload so the bill
  // tabs' sync `getParliamentVoteSummary` getter resolves (the related votes
  // carry their tally on the live surface).
  const summaryByVoteKey = new Map(
    raw.relatedVotes.map((v) => [v.voteKey, primeRelatedVoteSummary(v)] as const),
  );
  // `voteLinks` carries the ROLE of each bill↔vote edge (`final_adoption`, …).
  // Only a `linked` edge is trustworthy — an unresolved one is a candidate, not
  // a fact — so unresolved roles are dropped rather than surfaced.
  const roleByVoteKey = new Map(
    (raw.voteLinks ?? [])
      .filter((l) => l.resolutionStatus === "linked")
      .map((l) => [l.voteKey, l.role]),
  );
  return raw.relatedVotes
    .map((v) => {
      const linkRole = roleByVoteKey.get(v.voteKey);
      return {
        voteId: v.voteKey,
        chamber: fromGraphqlChamber(v.chamber) ?? "camera",
        ...(v.voteSubject?.trim() ? { voteSubject: v.voteSubject.trim() } : {}),
        title: v.title ?? UNTITLED,
        ...(v.title == null ? { titleMissing: true } : {}),
        heldAt: toVoteDate(v.voteDate),
        // Same derivation the primed summary uses, so the hero and the vote
        // cards below it can never disagree about whether the division carried.
        outcome: toOutcome(v.outcome, v.tally),
        ...(linkRole ? { linkRole } : {}),
        // The full summary travels with the record: a server-rendered page never primes the browser cache.
        summary: summaryByVoteKey.get(v.voteKey),
      };
    })
    .sort(byVoteDateDesc);
}

/** Roles that actually establish a vote as the bill's FINAL vote. */
const FINAL_VOTE_ROLES: ReadonlySet<string> = new Set([
  "final_adoption",
  "final_rejection",
]);

export function isFinalBillVote(vote: { readonly linkRole?: string }): boolean {
  return vote.linkRole !== undefined && FINAL_VOTE_ROLES.has(vote.linkRole);
}

/**
 * What a final vote DECIDED — the MOTION composed with whether it CARRIED.
 *
 * Neither field answers this alone, and reading either one by itself is a
 * mistake this codebase has now made in both directions:
 *
 *  - `outcome` is (pentru > impotriva) and nothing else, so a chamber adopting a
 *    REJECTION report scores "adoptat" on the very vote that threw the bill out
 *    — 2,995 of the 3,009 divisions the data calls `final_rejection`.
 *  - `bill_vote_links.role` names the MOTION ON THE FLOOR, not the result. A
 *    `final_adoption` motion can be voted DOWN, and 441 of them were: on
 *    L334/2026 the Senate voted 7–49–44 against adopting the bill, and reading
 *    the role alone announced "Adoptat" over a tally that rejected it.
 *
 * The Senate's own vocabulary is what settles it — `Vot final` puts the BILL on
 * the floor (4,406 carried, 435 failed) while `Raport de respingere` puts the
 * rejection report there (1,579 carried). Same chamber, same field, opposite
 * meanings, separable only by composing the motion with the count.
 *
 * Deliberately silent in three cases:
 *  - a rejection motion that FAILED (8 divisions, e.g. cdep:28593 at 140–155):
 *    the chamber declined to throw the bill out, which is neither an adoption
 *    nor a rejection. `rejection_failed` says exactly that and nothing more —
 *    but ONLY when the division's own subject corroborates that the motion was
 *    a rejection. That state is 8 rows wide and review found 2 of them wrong
 *    because the ROLE was wrong: cdep:27636 carries role `final_rejection`
 *    while its official CDep page reads "Vot final Adoptare PL 448/2020"
 *    (7–163–122, an adoption that failed). Its subject is null, so requiring
 *    corroboration makes it abstain instead of announcing the opposite.
 *  - `egalitate` / `necunoscut`, where no result was established at all.
 *
 * ONLY NEGATIVE VERDICTS ARE ASSERTED, and that asymmetry is the point rather
 * than an omission. `respins` PROVES a motion failed — it did not clear even a
 * simple majority. `adoptat` proves only that it cleared a simple one, and an
 * organic law needs an ABSOLUTE majority the tally does not encode.
 *
 * That gap is not theoretical. cdep:33731 (PL 12/2024, Codul civil — "lege
 * organica") carries 164–60 and `outcome='adoptat'`, and the official CDep page
 * says "nu a fost întrunita majoritatea calificata": it FAILED. Reading the
 * counts as a verdict printed "Adoptat" over an official rejection. At least 20
 * final-vote links are provably wrong this way, and prod's own bill_events hold
 * 48 "vot final adoptare - fără majoritate" and 788 "respingere" statements, so
 * 20 is a floor and not a ceiling.
 *
 * So a CARRIED motion returns undefined and the chip names the motion without
 * claiming an outcome. The counts sit beside it and say what they actually say.
 * The missing fact — the chamber's own printed result line, which includes the
 * "lege organica" qualifier — exists on the source page and was never extracted;
 * when it is, this can assert positives again (user decision, 2026-07-29).
 * Until then „Adoptat" is said only where the steps of the bill's own record say
 * it of this vote and the count agrees: `isRecordedAsAdopted`.
 *
 * Chamber-scoped by nature: a Romanian bill is voted finally in EACH chamber, so
 * this is "what this chamber decided", not "the bill's fate". Callers must name
 * the chamber alongside it.
 */
export function getFinalBillVoteVerdict(vote: {
  readonly linkRole?: string;
  // REQUIRED, deliberately. As an optional it type-checked at every existing
  // call site while silently reverting them to the role-only reading this
  // function exists to remove.
  readonly outcome: VoteOutcome;
  /** The division's own subject, used to corroborate a `rejection_failed`. */
  readonly voteSubject?: string;
  // No `adoptat` in the return type ON PURPOSE — so the compiler, not a comment,
  // is what stops a caller from resurrecting a positive claim.
}): "respins" | "rejection_failed" | undefined {
  if (!isFinalBillVote(vote)) return undefined;
  // A motion whose result was never established decides nothing.
  if (vote.outcome !== "adoptat" && vote.outcome !== "respins")
    return undefined;
  // The motion CARRIED on the counts — which is not proof it carried in law.
  if (vote.outcome === "adoptat") return undefined;
  // Below a simple majority, so the motion certainly failed. What that means for
  // the bill depends on which motion it was.
  if (vote.linkRole === "final_adoption") return "respins";
  // A DEFEATED rejection is the rarest reading here and the only one that flips
  // on a single wrong role. Assert it only when the chamber's own subject
  // independently says the motion was a rejection.
  return subjectSaysRejection(vote.voteSubject)
    ? "rejection_failed"
    : undefined;
}

function subjectSaysRejection(subject: string | undefined): boolean {
  return (
    subject !== undefined && /\brespinger|\brespins/.test(foldText(subject))
  );
}

function primeRelatedVoteSummary(v: {
  voteKey: string;
  chamber: string;
  voteDate: string | null;
  voteSubject?: string | null;
  title: string | null;
  outcome: string | null;
  voteDateTimeText?: string | null;
  sourceUrl?: string | null;
  tally: RawParliamentTally;
}): ParliamentVoteSummary {
  const chamber = fromGraphqlVoteChamber(v.chamber) ?? "camera";
  const outcome = toOutcome(v.outcome, v.tally);
  const summary = ParliamentVoteSummarySchema.parse({
    voteId: v.voteKey,
    chamber,
    ...(v.voteSubject?.trim() ? { voteSubject: v.voteSubject.trim() } : {}),
    title: v.title ?? UNTITLED,
    ...(v.title == null ? { titleMissing: true } : {}),
    heldAt: toVoteDate(v.voteDate),
    ...(v.voteDateTimeText?.trim() ? { heldAtSourceText: v.voteDateTimeText.trim() } : {}),
    voteType: "deschis",
    outcome,
    outcomeLabel: OUTCOME_LABEL[outcome],
    tally: {
      pentru: num(v.tally.pentru),
      impotriva: num(v.tally.impotriva),
      abtinere: num(v.tally.abtinere),
      nuAVotat: num(v.tally.nuAVotat),
    },
    ...missingTally(v.tally),
    ...(httpUrl(v.sourceUrl) ? { sourceUrl: httpUrl(v.sourceUrl) } : {}),
  });
  primeVoteSummary(summary);
  return summary;
}

/** The bases that say the steps were read and hold no day of promulgation. Any other value explains nothing. */
const NO_PROMULGATION_DAY: ReadonlySet<string> = new Set(["undated_decree", "no_decree"]);

/**
 * What a law's page says of its promulgation: the day, that the Chamber's steps hold none, or nothing.
 *
 * A day counts only in the law's own year or in the December before it (laws 1 to 9 of 1998 were signed in December
 * 1997): the source prints a few in a wrong year (Law 6/2016), and then the page says nothing at all. The missing day
 * is said only of a bill that has steps from the Chamber.
 *
 * This line stands only on the law's listed record: the two chambers print different days for 3% of the laws, and a law
 * has one day. The steps keep each chamber's own day, with its source.
 */
function promulgationOf(
  raw: Pick<RawParliamentBillDetail, "billKey" | "canonicalBillKey" | "dossierBillKeys" | "finalLawYear" | "promulgatedAt" | "promulgatedAtBasis">,
): Pick<ParliamentBillLawMilestone, "promulgatedAt" | "promulgatedAtSource" | "promulgationDayMissing"> {
  const { promulgatedAt: day, finalLawYear: year } = raw;
  if (raw.canonicalBillKey && raw.canonicalBillKey !== raw.billKey) return {};
  if (day) {
    if (year == null || !(day.startsWith(`${year}-`) || day.startsWith(`${year - 1}-12-`))) return {};
    // The record whose step gave the day: this one, or the other chamber's.
    const twin = raw.dossierBillKeys?.find((key) => key !== raw.billKey);
    const source = { decree_event: raw.billKey, twin_decree_event: twin }[raw.promulgatedAtBasis ?? ""];
    return { promulgatedAt: day, ...(source ? { promulgatedAtSource: source.startsWith("senat:") ? "senat" : "camera" } : {}) };
  }
  const hasChamberSteps = (raw.dossierBillKeys ?? [raw.billKey]).some((key) => !key.startsWith("senat:"));
  return hasChamberSteps && NO_PROMULGATION_DAY.has(raw.promulgatedAtBasis ?? "") ? { promulgationDayMissing: true } : {};
}

/**
 * Map a full bill detail. Real `documents`, `relatedVotes`, `initiators`, and
 * `summary` (from the final-law act link) come from GraphQL; the chronological
 * `passage` timeline is built from real events grouped into Camera / Senat /
 * final buckets. The summary's `longTitle` reuses the title (no separate field).
 */
export function mapBillDetail(
  raw: RawParliamentBillDetail,
): ParliamentBillDetail {
  const summary = mapBillSummary(raw, raw.events);
  const dossierBillIds = raw.dossierBillKeys ?? [raw.billKey];
  const timeline = buildBillTimeline(raw.events, dossierBillIds, raw.billKey);

  // A parliamentary bill whose initiators we could not RESOLVE to member rows is
  // still a parliamentary bill. It used to fall through to the `guvern` arm and
  // print "Guvernul României" — naming the wrong initiator on 1,244 live bills
  // that the server classifies parliamentary from their own mentions list but
  // whose mandate keys are unresolved. Absent detail is shown as absent.
  const billInitiator =
    summary.billType === "parlamentar"
      ? {
          type: "parlamentar" as const,
          memberCount: raw.initiators.length,
          members: raw.initiators
            .slice(0, 3)
            .flatMap(({ mandateKey, fullName }) => (fullName ? [{ memberId: mandateKey, memberName: fullName }] : [])),
        }
      : summary.billType === "cetateni"
        ? {
            type: "cetateni" as const,
            departmentName: "Inițiativă legislativă a cetățenilor",
          }
        : {
            type: "guvern" as const,
            departmentName: "Guvernul României",
          };

  const lawLink = raw.actLinks.find(
    (l) =>
      l.relationshipKind === "becomes_law" && l.resolutionStatus === "linked",
  );
  const lawMilestone = raw.finalLawNumber
    ? {
        lawNumber: raw.finalLawNumber,
        ...(raw.finalLawYear != null ? { lawYear: raw.finalLawYear } : {}),
        ...(lawLink?.legalAct?.actId ? { actId: lawLink.legalAct.actId } : {}),
        ...(lawLink?.legalAct?.title
          ? { actTitle: lawLink.legalAct.title }
          : {}),
        ...promulgationOf(raw),
      }
    : undefined;
  const summaryText = lawMilestone
    ? `Devenit ${lawMilestone.actTitle ?? `Legea nr. ${lawMilestone.lawNumber}/${lawMilestone.lawYear ?? ""}`}.`
    : undefined;

  // AI-generated metadata; `valueClass` is lifted out for the summary-card gate.
  const aiMetadata = raw.aiMetadata
    ? mapBillAiMetadata(raw.aiMetadata)
    : undefined;

  const relatedVotes = mapBillRelatedVotes(raw);
  const currentText = currentBillText({
    events: raw.events,
    isLaw: Boolean(raw.finalLawNumber),
    carriedFinalVoteDays: relatedVotes.flatMap((vote) =>
      vote.linkRole === "final_adoption" && vote.outcome === "adoptat" && vote.heldAt ? [vote.heldAt.slice(0, 10)] : [],
    ),
  });
  const governmentRegistration = buildGovernmentRegistration(raw);
  // Kept as OUR classification with the rule that produced it, separately from
  // `billType` — which the same value now drives, but which the page prints as
  // a plain type label. Only the two values the server can produce are accepted;
  // a third would be dropped rather than shown as a classification we cannot
  // explain.
  const initiatorClassification: ParliamentBillInitiatorClassification | undefined =
    raw.initiatorType === "government" || raw.initiatorType === "parliamentary"
      ? {
          value: raw.initiatorType,
          ...(raw.initiatorTypeMethod?.trim()
            ? { method: raw.initiatorTypeMethod.trim() }
            : {}),
          ...(raw.initiatorTypeConfidence?.trim()
            ? { confidence: raw.initiatorTypeConfidence.trim() }
            : {}),
        }
      : undefined;

  return ParliamentBillDetailSchema.parse({
    ...(raw.canonicalBillKey?.trim() ? { canonicalBillId: raw.canonicalBillKey.trim() } : {}),
    ...summary,
    longTitle: raw.title ?? summary.title,
    summary: summaryText,
    initiator: billInitiator,
    ...(aiMetadata ? { aiMetadata, valueClass: aiMetadata.valueClass } : {}),
    // Drop any document without an absolute URL — the UI schema requires
    // `.url()`, and one malformed link must not fail the whole bill page.
    //
    // NO publishedAt: `bill_documents` carries no date. Every document used to
    // be stamped with the bill's LATEST EVENT date, so a 2012 first-reading PDF
    // and a 2023 promulgation text both claimed the same 2023 publication date.
    // The date is optional now and the UI omits it.
    documents: raw.documents
      // `absoluteUrl`, not a bare prefix test: the literal "http://" passes a
      // startsWith check and then fails the schema's `.url()` INSIDE
      // `ParliamentBillDetailSchema.parse`, which throws and blanks the whole
      // bill page — the exact opposite of the "one malformed link must not fail
      // the page" rule this filter exists to implement. (All 296,746 live
      // document URLs are well-formed today; this is defence, not a repair.)
      .flatMap((d, i) => {
        const url = absoluteUrl(d.url);
        return url
          ? [
              {
                documentId: `${d.sourceBillKey ?? raw.billKey}-doc-${d.position ?? i}`,
                label: d.label ?? d.kind?.toUpperCase() ?? "Document",
                url,
              },
            ]
          : [];
      }),
    ...(absoluteUrl(currentText?.url) ? { currentText } : {}),
    timeline,
    ...(lawMilestone ? { lawMilestone } : {}),
    relatedVotes,
    // Server-merged twin-pair dossier keys (requested view first); falls back
    // to the single requested key on servers without the field yet.
    dossierBillIds,
    procedure: mapBillProcedure(raw),
    sourceLinks: mapBillSourceLinks(raw),
    ...(renderableDate(raw.firstEventDate) !== undefined
      ? { firstEventAt: renderableDate(raw.firstEventDate) }
      : {}),
    ...(raw.lastEventSource?.trim()
      ? { lastEventSource: raw.lastEventSource.trim() }
      : {}),
    // Named for what it IS — when WE captured the row, not when the chamber
    // changed the bill. See the schema field for the measurement. Guarded like
    // firstEventAt: it is also handed straight to a date formatter.
    ...(renderableDate(raw.sourceUpdatedAt) !== undefined
      ? { sourceCapturedAt: renderableDate(raw.sourceUpdatedAt) }
      : {}),
    ...(raw.senateCod?.trim() ? { senateCod: raw.senateCod.trim() } : {}),
    ...(governmentRegistration ? { governmentRegistration } : {}),
    ...(initiatorClassification ? { initiatorClassification } : {}),
  });
}

/**
 * The Government's own registration for a bill it initiated, as one reference.
 *
 * Both halves are STRINGS server-side because the source stores them as text,
 * and both must be present: an "E 123" with no year identifies nothing, and a
 * bare year is not a reference at all.
 */
function buildGovernmentRegistration(
  raw: RawParliamentBillDetail,
): string | undefined {
  const number = raw.governmentENumber?.trim();
  const year = raw.governmentEYear?.trim();
  return number && year ? `E ${number}/${year}` : undefined;
}

/** Procedural facts, passed through raw — the vocabulary match happens at render. */
function mapBillProcedure(raw: RawParliamentBillDetail): ParliamentBillProcedure {
  return {
    ...(raw.decisionChamber?.trim()
      ? { decisionChamber: raw.decisionChamber.trim() }
      : {}),
    ...(raw.lawCharacter?.trim()
      ? { lawCharacter: raw.lawCharacter.trim() }
      : {}),
    // `?? undefined` and NOT `?? false`: the server sends null for the 21,242
    // bills whose source printed no procedure block, and "the source did not
    // say" must not arrive at the UI as "not urgent".
    ...(raw.procedureUrgency != null ? { urgency: raw.procedureUrgency } : {}),
    ...(raw.procedureRegime?.trim()
      ? { constitutionalRegime: raw.procedureRegime.trim() }
      : {}),
  };
}

/**
 * The official pages this bill can be read on, ordered chamber-first.
 *
 * Each is filtered through `absoluteUrl`, not `httpUrl`, and the difference is
 * the whole point: `httpUrl` only checks the string STARTS with a scheme, so
 * the literal `"http://"` passes it and then fails the UI schema's `.url()` —
 * which throws inside `ParliamentBillDetailSchema.parse` and takes the ENTIRE
 * bill page down. That is the opposite of the rule this is supposed to follow,
 * so the filter here validates with the same parser the schema will use.
 */
function mapBillSourceLinks(
  raw: RawParliamentBillDetail,
): ParliamentBillSourceLink[] {
  const candidates: readonly {
    key: ParliamentBillSourceLink["key"];
    label: string;
    raw: string | null | undefined;
  }[] = [
    {
      key: "cdepProject",
      label: "Fișa proiectului la Camera Deputaților",
      raw: raw.cdepProjectUrl,
    },
    {
      key: "senateDetail",
      label: "Fișa proiectului la Senat",
      raw: raw.senateDetailUrl,
    },
    { key: "senateFile", label: "Fișa de înregistrare (Senat)", raw: raw.senateFileUrl },
    {
      key: "senateOpinions",
      label: "Avize și puncte de vedere (Senat)",
      raw: raw.senateOpinionsUrl,
    },
  ];

  return candidates.flatMap(({ key, label, raw: value }) => {
    const url = absoluteUrl(value);
    return url ? [{ key, label, url }] : [];
  });
}

/**
 * An http(s) URL that will actually SURVIVE `z.string().url()`.
 *
 * `httpUrl` answers "does this look like a link"; this answers "can this be
 * published", which is the question a value about to enter a `.url()` schema
 * has to pass. Parsing with the URL constructor is the cheapest way to ask the
 * same question the validator will.
 */
function absoluteUrl(value: string | null | undefined): string | undefined {
  const candidate = httpUrl(value);
  if (candidate === undefined) return undefined;
  try {
    const parsed = new URL(candidate);
    return parsed.hostname === "" ? undefined : candidate;
  } catch {
    return undefined;
  }
}

/**
 * A date we can hand to a formatter without it throwing.
 *
 * `toIsoDate` PASSES THROUGH anything it does not recognise — a source value of
 * "x" comes back as "x", reaches `formatBillDate`, and raises
 * `RangeError: Invalid time value` inside render, blanking the page. A date we
 * cannot parse is treated as a date we do not have.
 */
function renderableDate(value: string | null | undefined): string | undefined {
  const iso = toIsoDate(value, "");
  if (!iso) return undefined;
  return Number.isNaN(new Date(iso).getTime()) ? undefined : iso;
}

/**
 * A GraphQL `Date` kept as a CALENDAR date — deliberately NOT `renderableDate`.
 *
 * `renderableDate` routes through `toIsoDate`, which welds `T00:00:00+03:00`
 * onto a bare date. That turns a day on a calendar into an instant, and the
 * instant then renders in the reader's timezone: `2026-03-14` printed as
 * 13 martie in UTC, in Bucharest and in New York alike. A date the source
 * printed has no time and no zone, so it must not acquire one in transit — the
 * value is carried through unchanged and formatted in UTC at the edge.
 */
function calendarDate(value: string | null | undefined): string | undefined {
  const trimmed = value?.trim();
  if (!trimmed) return undefined;
  const parts = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
  if (!parts) return undefined;
  // Shape alone is not validity: '2026-13-45' matches and is not a date.
  return Number.isNaN(new Date(`${parts[0]}T00:00:00Z`).getTime())
    ? undefined
    : parts[0];
}

/** Milestone keywords (RO, diacritic-insensitive) — highlighted timeline rows. */
const MILESTONE_PATTERNS = [
  "adoptat",
  "adoptata",
  "respins",
  "promulg",
  "lege ",
  "reexaminare",
  "inaintat la senat",
  "trimitere la pre", // trimitere la Preşedinte
  "monitorul oficial",
];

function isMilestoneDescription(description: string): boolean {
  const folded = foldSlug(description).replace(/-/g, " ");
  return MILESTONE_PATTERNS.some((p) =>
    folded.includes(foldSlug(p).replace(/-/g, " ")),
  );
}

/** Extract absolute doc URLs from the per-event `docs` JSON blob (often empty). */
function extractEventDocUrls(docs: unknown): string[] {
  const urls: string[] = [];
  const visit = (v: unknown): void => {
    if (typeof v === "string") {
      if (/^https?:\/\//i.test(v)) urls.push(v);
    } else if (Array.isArray(v)) {
      v.forEach(visit);
    } else if (v && typeof v === "object") {
      Object.values(v as Record<string, unknown>).forEach(visit);
    }
  };
  visit(docs);
  return Array.from(new Set(urls));
}

/**
 * Light defensive cleanup of an event description. The scrapper reparse cleans
 * descriptions at SOURCE (glued tokens + a redundant leading date), so this only
 * strips a leading `dd.mm.yyyy |` / `dd.mm.yyyy` prefix + a leading bare `- ` and
 * collapses whitespace — no heavy client regex, and it NEVER drops post-content
 * (it must not split on `|` and discard the meaningful tail, e.g. the promulgare
 * text that follows a leading date).
 */
function cleanEventDescription(description: string | null | undefined): string {
  if (!description) return "";
  return description
    .replace(/^\s*\d{1,2}\.\d{1,2}\.\d{4}\s*\|?\s*/, "") // leading "dd.mm.yyyy |"
    .replace(/^\s*-\s*/, "") // leading bullet
    .replace(/\s+/g, " ")
    .trim();
}

/** A step the source left undescribed. Romanian, like the rest of the record; the page prints its own label. */
const UNDESCRIBED_STEP = "Etapă procedurală";

/**
 * Build the chronological timeline in raw `position` order (NOT date-sorted — a
 * "Termen adoptare" deadline date would otherwise jumble the procedural order).
 * Each event becomes a step with its resolved vote (cdep:${voteIdv}), per-event
 * doc URLs, the real chamberCode (null today → no fabricated phase), and a
 * milestone flag. No `passage`-style chamber invention.
 */
function buildBillTimeline(
  events: readonly RawParliamentBillEvent[],
  dossierBillIds: readonly string[],
  fallbackBillId: string,
): ParliamentBillTimelineStep[] {
  const viewOrder = new Map(
    dossierBillIds.map((billId, index) => [billId, index]),
  );
  return [...events]
    .sort((a, b) => {
      const aView =
        viewOrder.get(a.sourceBillKey ?? fallbackBillId) ??
        dossierBillIds.length;
      const bView =
        viewOrder.get(b.sourceBillKey ?? fallbackBillId) ??
        dossierBillIds.length;
      return aView - bView || a.position - b.position;
    })
    .map((e) => {
      const cleanedDescription = cleanEventDescription(e.description);
      const description = cleanedDescription || UNDESCRIBED_STEP;
      const sourceBillKey = e.sourceBillKey ?? fallbackBillId;
      return {
        stepId: `ev-${sourceBillKey}-${e.position}`,
        position: e.position,
        // WHICH official record this step came from. A bicameral bill is two
        // independent dossiers — 19,031 of 19,068 merged dossiers carry steps
        // dated the same day in both — so a merged timeline that does not say
        // which chamber's record a row belongs to implies one authoritative
        // sequence that does not exist.
        sourceBillKey,
        description,
        ...(cleanedDescription ? {} : { descriptionMissing: true }),
        ...(e.eventDate
          ? { date: toIsoDate(e.eventDate, "") || undefined }
          : {}),
        ...(e.eventDateText ? { dateText: e.eventDateText } : {}),
        ...(e.chamberCode ? { chamberCode: e.chamberCode } : {}),
        ...(e.committee && e.committee.length > 0
          ? { committee: e.committee }
          : {}),
        ...(e.voteIdv ? { voteId: `cdep:${e.voteIdv}` } : {}),
        docUrls: extractEventDocUrls(e.docs),
        isMilestone: isMilestoneDescription(description),
        // Procedure model. Absent on an event the derive has not classified —
        // the renderer treats that as a step, so nothing is ever hidden.
        ...(e.rowKind
          ? { rowKind: e.rowKind as "step" | "attachment" | "unclassified" }
          : {}),
        ...(e.parentPosition != null
          ? { parentPosition: e.parentPosition }
          : {}),
        ...(e.stepKind ? { stepKind: e.stepKind } : {}),
        ...(e.actorKind ? { actorKind: e.actorKind } : {}),
        links: (e.links ?? []).map((l) => ({
          linkKind: l.linkKind as ParliamentBillStepLink["linkKind"],
          targetKey: l.targetKey,
          sourceHref: l.sourceHref,
          sourceText: l.sourceText,
          resolutionStatus:
            l.resolutionStatus as ParliamentBillStepLink["resolutionStatus"],
        })),
      };
    });
}

// ── member profile (speeches / questions / initiatives → UI shape) ──────────

/**
 * That an answer is recorded, from the evidence of our reading. Without one nothing is said: most pages are read within
 * days of the question, before an answer is due, and the API does not serve the day of the reading. Nor is anything
 * said of a political declaration, which the Senate lists with the questions and which asks for no answer.
 */
function questionStatus(controlType: string | null | undefined, evidence: string | null | undefined): Pick<MemberWrittenQuestion, "status"> {
  if (controlType === "political_declaration") return {};
  if (evidence === "observed_response") return { status: "raspuns" };
  return {};
}

function questionKind(controlType: string | null | undefined): Pick<MemberWrittenQuestion, "kind"> {
  const kind = MemberQuestionKindSchema.safeParse(controlType);
  return kind.success ? { kind: kind.data } : {};
}

export function mapMemberProfile(raw: {
  mandateKey: string;
  fullName: string | null;
  constituencyName: string | null;
  legislature: string | null;
  controlItems: {
    total: number;
    items: Array<{
      itemKey: string;
      controlType?: string | null;
      title: string | null;
      itemDate: string | null;
      responseEvidenceState?: string | null;
      sourceUrl?: string | null;
      aiMetadata?: RawParliamentAiControlItemMetadata | null;
    }>;
  };
  declarations: Array<{
    declarationType: string;
    declarationDate: string | null;
    label: string | null;
    fileUrl: string;
  }>;
}): ParliamentMemberProfile {
  // Control items (questions/interpellations) map to the "written questions"
  // surface. aiMetadata (when present) carries the AI summary shown in a
  // collapsed <details> per item.
  const writtenQuestions = raw.controlItems.items.map((c) => ({
    questionId: c.itemKey,
    ...(c.itemDate ? { submittedAt: toIsoDate(c.itemDate, c.itemDate) } : {}),
    title: c.title ?? UNTITLED,
    ...(c.title == null ? { titleMissing: true } : {}),
    ...questionKind(c.controlType),
    ...questionStatus(c.controlType, c.responseEvidenceState),
    ...(httpUrl(c.sourceUrl) ? { sourceUrl: httpUrl(c.sourceUrl) } : {}),
    ...(c.aiMetadata
      ? { aiMetadata: mapControlItemAiMetadata(c.aiMetadata) }
      : {}),
  }));

  // `fileUrl` is the declaration — prod stores only the link to the state's
  // public-by-law PDF (contract §6), so dropping it left an unverifiable row.
  const interestDeclarations = raw.declarations.map((d, i) => ({
    declarationId: `${raw.mandateKey}-decl-${i}`,
    category: d.label ?? d.declarationType,
    description: d.declarationType,
    ...(d.declarationDate
      ? { registeredAt: toIsoDate(d.declarationDate, d.declarationDate) }
      : {}),
    ...(httpUrl(d.fileUrl) ? { fileUrl: httpUrl(d.fileUrl) } : {}),
  }));

  return ParliamentMemberProfileSchema.parse({
    memberId: raw.mandateKey,
    writtenQuestions,
    // The EXACT control-item count, so the tab can say how much it is showing.
    writtenQuestionsTotal: raw.controlItems.total,
    interestDeclarations,
    // The portrait is not on the live surface (server gap).
  });
}

// ── member initiatives (paginated; server-ordered registration-date DESC) ────

/**
 * Map a paginated member-initiatives page. Preserves the SERVER order (no
 * client sort — the server returns these registration-date DESC, latest-first).
 */
export function mapMemberInitiatives(
  memberId: string,
  raw: { total: number; initiatives: readonly RawParliamentInitiative[] },
  page: number,
  pageSize: number,
): ParliamentMemberInitiativesList {
  const total = raw.total;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  return ParliamentMemberInitiativesListSchema.parse({
    memberId,
    initiatives: raw.initiatives.map((i) => ({
      initiativeId: i.initiativeKey,
      title: i.title ?? UNTITLED,
      ...(i.title == null ? { titleMissing: true } : {}),
      registeredAt: i.registrationDate
        ? toIsoDate(i.registrationDate, "")
        : undefined,
      status: i.status ?? undefined,
      billId: i.billKey ?? undefined,
      promulgatedLawNumber: i.promulgatedLawNumber ?? undefined,
      promulgatedLawYear: i.promulgatedLawYear ?? undefined,
    })),
    total,
    page: Math.min(Math.max(1, page), totalPages),
    pageSize,
    totalPages,
  });
}

export { ParliamentChamberSchema };
