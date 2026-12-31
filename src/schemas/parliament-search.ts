import { z } from "zod";
import { lazySchema, type LazyOutput } from "@/lib/route-contract";

/**
 * The /parlament routes' search params, and the value lists they share with
 * the data schemas in `parliament.ts` (which builds its enums from them and
 * re-exports this module). Apart from those, so that the route files, which
 * every page loads, carry only these: the data schemas cost ~50 ms of
 * evaluation on the mobile profile (2026-10-27 audit, PERF-003). Lazy, so
 * nothing here is built until a /parlament route is matched
 * (docs/route-contracts.md).
 */

export const MEMBER_VOTE_CHOICES = [
  "pentru",
  "impotriva",
  "abtinere",
  "nu_a_votat",
] as const;
export type MemberVoteChoice = (typeof MEMBER_VOTE_CHOICES)[number];

/**
 * `adoptat` and `respins` are the SERVER's two values (prod 2026-07-29: 16,916
 * and 3,627, plus 202 rows with no published result). `egalitate` and
 * `necunoscut` are DERIVED here from the tally — a tie the server's
 * pentru>impotriva rule would badge backwards, and the 202 divisions where the
 * source published no result.
 *
 * `amânat` is dropped: it is neither a server value nor a derived one, so
 * filtering by it returned nothing while looking like a supported choice. The
 * source never asserts a postponement, and naming one invents a procedural
 * decision — `necunoscut` is what actually happened.
 */
export const VOTE_OUTCOMES = [
  "adoptat",
  "respins",
  "egalitate",
  "necunoscut",
] as const;
export type VoteOutcome = (typeof VOTE_OUTCOMES)[number];

/**
 * Ordering for the votes list. `voteDate` is the reader-meaningful axis;
 * `voteKey` exists because the server offers it as a stable tiebreak, and both
 * directions page correctly.
 */
export const VOTE_SORTS = [
  "voteDate_desc",
  "voteDate_asc",
  "voteKey_desc",
  "voteKey_asc",
] as const;
export type VoteSort = (typeof VOTE_SORTS)[number];

export const VOTE_KINDS = [
  "legislative",
  "amendment",
  "procedural",
  "chamber_decision",
  "attendance",
  "unclassified",
] as const;
export type VoteKind = (typeof VOTE_KINDS)[number];

export const BILL_TYPES = [
  "guvern",
  "parlamentar",
  "cetateni",
  "ordonanta",
] as const;
export type BillType = (typeof BILL_TYPES)[number];

export const BILL_CURRENT_LOCATIONS = [
  "camera",
  "senat",
  "mediere",
  "presedinte",
  "promulgat",
  "respins",
  "retras",
  // Lapsed/terminated procedure ("clasat" / "procedură legislativă încetată") —
  // a terminal outcome distinct from rejection (parliament.bill-lifecycle.v2).
  "clasat",
] as const;
export type BillCurrentLocation = (typeof BILL_CURRENT_LOCATIONS)[number];

export const BILL_SORT_BYS = [
  "title_asc",
  "title_desc",
  "updated_desc",
  "updated_asc",
] as const;
export type BillSortBy = (typeof BILL_SORT_BYS)[number];

export const PARLIAMENT_TABS = [
  "prezentare",
  "membri",
  "voturi",
  "grupuri",
  "proiecte",
] as const;
export type ParliamentTabId = (typeof PARLIAMENT_TABS)[number];

/**
 * A calendar-REAL `YYYY-MM-DD` day, or `undefined`. The regex alone admits
 * impossible values (`2026-99-99`, `2026-02-30`) that then throw RangeError in
 * the Intl date/chip formatters — so we also round-trip through UTC and require
 * the parsed date to re-serialise to the same string. `.catch(undefined)` keeps
 * the lenient contract: any junk (bad shape OR impossible date) falls to
 * undefined, it never throws.
 */
const strictIsoDateParam = () =>
  z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .refine((day) => {
      const parsed = new Date(`${day}T00:00:00Z`);
      return (
        !Number.isNaN(parsed.getTime()) &&
        parsed.toISOString().slice(0, 10) === day
      );
    })
    .optional()
    .catch(undefined);

/** A year in an address, four digits. An empty value is no year: a plain coercion reads it as the year 0. */
const yearParam = () => z.preprocess(digitsAsNumber, z.number().int().min(1000).max(9999).optional()).catch(undefined).optional();

/**
 * A typed text key of a list: a number the router read is the text typed
 * (`numberAsText`); anything else it cannot read is dropped. The outer
 * `.optional()` keeps the key optional in the route's input type.
 */
const typedText = <T extends z.ZodType>(schema: T) =>
  z.preprocess(numberAsText, schema.optional()).catch(undefined).optional();

/**
 * Every key the Parliament lists read, each `.optional().catch(undefined)`: a
 * value a list cannot read is dropped, never thrown (a throwing schema is a 500
 * for the whole page on the server). Built on first use.
 */
const parliamentListFields = () => ({
  /**
   * `comun` is a VOTES-only value (joint sittings); member surfaces treat it
   * like `all`, because no member roster belongs to a joint sitting.
   */
  chamber: z
    .enum(["camera", "senat", "comun", "all"])
    .optional()
    .catch(undefined),
  judet: typedText(z.union([z.string(), z.array(z.string())])),
  grup: typedText(z.union([z.string(), z.array(z.string())])),
  q: typedText(z.string()),
  find: z
    .union([z.literal("1"), z.literal(1)])
    .optional()
    .catch(undefined),
  from: strictIsoDateParam(),
  to: strictIsoDateParam(),
  outcome: z.enum(VOTE_OUTCOMES).optional().catch(undefined),
  /**
   * Votes narrowed to one GROUP's stance — `grupVot` names the group, `alegere`
   * the stance. Both must be present to constrain anything; either one alone is
   * dropped by `buildVotesFilter`.
   *
   * Deliberately NOT the existing `grup` param, which is a MEMBERS facet on the
   * same unified search object: reusing it would make a group selected on the
   * members tab silently filter the votes tab when a reader switches tabs.
   *
   * `grupVot` is the group name AS THE VOTE DATA SPELLS IT, which is not always
   * how the nomenclator spells it (the vote records say `neafiliat` where the
   * group directory says `Neafiliaţi`). It is not a slug.
   */
  grupVot: typedText(z.string()),
  alegere: z.enum(MEMBER_VOTE_CHOICES).optional().catch(undefined),
  /**
   * Vote KIND — what the chamber was actually voting on.
   *
   * Only `legislative` rests on a column (`bill_key IS NOT NULL`). The other
   * five are classified from the free-text title, so the UI must not present
   * them as equally certain. See `VOTE_KIND_LABELS`.
   */
  tipVot: z
    .union([z.enum(VOTE_KINDS), z.array(z.enum(VOTE_KINDS))])
    .optional()
    .catch(undefined),
  /** Ordering. Absent = the server default, newest vote first. */
  ordine: z.enum(VOTE_SORTS).optional().catch(undefined),
  billType: z.enum(BILL_TYPES).optional().catch(undefined),
  billLocation: z.enum(BILL_CURRENT_LOCATIONS).optional().catch(undefined),
  sortBy: z.enum(BILL_SORT_BYS).optional().catch(undefined),
  page: z.coerce.number().int().min(1).optional().catch(undefined),
  pageSize: z.coerce
    .number()
    .int()
    .min(1)
    .max(100)
    .optional()
    .catch(undefined),
});

/**
 * The legacy unified search of `/parlament?tab=…`. No route validates with it
 * any more (each list has its own address and keys since 9 Dec 2026, and
 * `/parlament?tab=…` answers 301); its type stays the one the list components
 * and the dev prototypes take.
 */
export const ParliamentSearchSchema = lazySchema(() =>
  z.object({
    tab: z.enum(PARLIAMENT_TABS).optional().catch(undefined),
    ...parliamentListFields(),
  }),
);
export type ParliamentSearch = LazyOutput<typeof ParliamentSearchSchema>;

/** The keys of the votes list, `/parlament/voturi`. */
export const PARLIAMENT_VOTES_LIST_KEYS = [
  "q",
  "chamber",
  "from",
  "to",
  "outcome",
  "tipVot",
  "grupVot",
  "alegere",
  "ordine",
  "grup",
  "page",
  "pageSize",
] as const;

/** The keys of the bills list, `/parlament/proiecte`. */
export const PARLIAMENT_BILLS_LIST_KEYS = [
  "q",
  "billType",
  "billLocation",
  "from",
  "to",
  "sortBy",
  "page",
  "pageSize",
] as const;

/** The keys of the members list, `/parlament/grupuri` (`find` opens the find-your-representative dialog). */
export const PARLIAMENT_MEMBERS_LIST_KEYS = [
  "chamber",
  "judet",
  "grup",
  "q",
  "find",
  "page",
  "pageSize",
] as const;

type ListFieldKey = keyof ReturnType<typeof parliamentListFields>;

/** A list's search object: the fields it reads. Built only inside `lazySchema`. */
function listObject<const K extends readonly ListFieldKey[]>(keys: K) {
  const fields = parliamentListFields();
  return z.object(
    Object.fromEntries(keys.map((key) => [key, fields[key]])) as Pick<
      ReturnType<typeof parliamentListFields>,
      K[number]
    >,
  );
}

/**
 * Each list's own search (9 Dec 2026): the keys it reads, nothing else. A key
 * of another list or a `tab` is not known here, so a link that carries one
 * keeps it raw in the address (the root's search is passthrough) and the list
 * ignores it.
 */
export const ParliamentVotesListSearchSchema = lazySchema(() =>
  listObject(PARLIAMENT_VOTES_LIST_KEYS),
);
export type ParliamentVotesListSearch = LazyOutput<
  typeof ParliamentVotesListSearchSchema
>;

export const ParliamentBillsListSearchSchema = lazySchema(() =>
  listObject(PARLIAMENT_BILLS_LIST_KEYS),
);
export type ParliamentBillsListSearch = LazyOutput<
  typeof ParliamentBillsListSearchSchema
>;

export const ParliamentMembersListSearchSchema = lazySchema(() =>
  listObject(PARLIAMENT_MEMBERS_LIST_KEYS),
);
export type ParliamentMembersListSearch = LazyOutput<
  typeof ParliamentMembersListSearchSchema
>;

export const ParliamentHubSearchSchema = ParliamentSearchSchema;
export type ParliamentHubSearch = ParliamentSearch;

export const ParliamentGroupsSearchSchema = ParliamentSearchSchema;
export type ParliamentGroupsSearch = ParliamentSearch;

export const ParliamentMembersSearchSchema = ParliamentSearchSchema;
export type ParliamentMembersSearch = ParliamentSearch;

export const ParliamentVotesSearchSchema = ParliamentSearchSchema;
export type ParliamentVotesSearch = ParliamentSearch;

export const ParliamentBillsSearchSchema = ParliamentSearchSchema;
export type ParliamentBillsSearch = ParliamentSearch;

/**
 * Search params for the member voting-history tab (heatmap + advanced filters).
 * Lenient like `ParliamentSearchSchema` — every field `.optional().catch(undefined)`
 * so a hand-edited/junk URL never throws, it just drops the bad facet.
 *   - `from`/`to`  — inclusive vote-date range (YYYY-MM-DD).
 *   - `choice`     — one or more of pentru|impotriva|abtinere|nu_a_votat.
 *   - `outcome`    — division outcome (adoptat|respins).
 *   - `session`    — proprie (member's own chamber) | comun (joint sitting).
 *   - `an`         — heatmap year (drives the vote-activity aggregate).
 */
export const MemberVotesSearchSchema = lazySchema(() =>
  z.object({
    // Strict, calendar-REAL YYYY-MM-DD: a junk or impossible date (`?from=abc`,
    // `?from=2026-99-99`) must fall to undefined here, not reach the chip/date
    // formatters (RangeError: Invalid time value).
    from: strictIsoDateParam(),
    to: strictIsoDateParam(),
    choice: z
      .union([z.string(), z.array(z.string())])
      .optional()
      .catch(undefined),
    outcome: z.enum(["adoptat", "respins"]).optional().catch(undefined),
    session: z.enum(["proprie", "comun"]).optional().catch(undefined),
    an: yearParam(),
  }),
);
export type MemberVotesSearch = LazyOutput<typeof MemberVotesSearchSchema>;

/**
 * Search params for the member interventii tab (speech heatmap + filters +
 * free-text). Lenient like `MemberVotesSearchSchema` — every field
 * `.optional().catch(undefined)` so a junk/hand-edited URL never throws.
 *   - `from`/`to`  — inclusive spoken-date range (YYYY-MM-DD).
 *   - `session`    — proprie (member's own chamber) | comun (joint sitting).
 *   - `q`          — free-text over title + summary + verbatim transcript.
 *   - `an`         — heatmap year (drives the speech-activity aggregate).
 */
export const MemberSpeechesSearchSchema = lazySchema(() =>
  z.object({
    from: strictIsoDateParam(),
    to: strictIsoDateParam(),
    session: z.enum(["proprie", "comun"]).optional().catch(undefined),
    // Trimmed free-text; empty/oversized junk collapses to undefined so it never
    // reaches the query arg or the chip formatter.
    // The router reads `q=2024` as a number: it is still the words typed.
    q: typedText(z.string().trim().min(1).max(200)),
    an: yearParam(),
  }),
);
export type MemberSpeechesSearch = LazyOutput<
  typeof MemberSpeechesSearchSchema
>;

/**
 * Which of the two stenograme views is showing. SITTINGS IS THE DEFAULT and the
 * default renders with NO param: a stenogram is a document, so the primary unit
 * of the surface is the sitting, not the isolated turn. `interventii` is the
 * cross-sitting search over individual contributions.
 */
export const PARLIAMENT_STENOGRAME_VIEWS = ["sedinte", "interventii"] as const;
export type ParliamentStenogrameView =
  (typeof PARLIAMENT_STENOGRAME_VIEWS)[number];

/**
 * Availability facet on the sittings view — the SERVED-READING promise of a
 * capture, surfaced as a filter because "show me only sittings I can actually
 * read" is a real question. Values match the server enum exactly.
 */
const stenogramAvailabilityParam = () =>
  z.enum(["COMPLETE", "PARTIAL", "SOURCE_ONLY"]).optional().catch(undefined);
export const ParliamentStenogramAvailabilityParamSchema = lazySchema(
  stenogramAvailabilityParam,
);

/**
 * Search params for the global stenograme page (/parlament/stenograme).
 * Lenient like the other parliament search schemas — junk never throws.
 *   - `view`     — sedinte (default, omitted from the URL) | interventii.
 *   - `an`       — selected year. On the INTERVENTII view it is load-bearing for
 *                  the list too, not just the heatmap: the server refuses an
 *                  unbounded speeches query, so when neither `vorbitor` nor
 *                  from/to is set the client sends the year window. On the
 *                  SEDINTE view it is a plain facet — the sittings table is one
 *                  row per capture with an indexed date, so it needs no bound
 *                  and the default view is the whole history, newest first.
 *   - `camera`   — camera | senat | comun (joint sittings) — one 3-way facet.
 *   - `vorbitor` — the speaker's mandateKey (picked via the roster combobox).
 *                  On sittings it selects the sittings where that speaker holds
 *                  at least one PUBLIC contribution.
 *   - `from`/`to`— inclusive date range (YYYY-MM-DD).
 *   - `q`        — free-text. The two views search DIFFERENT things and say so:
 *                  sittings run a full-history search over the canonical
 *                  transcript projection; interventions run the depth-reported
 *                  title/summary(+transcript) search.
 *   - `disponibilitate` — sittings-only availability facet.
 *   - `persoana` — a speaker across legislatures: the person's id from
 *                  `parliamentResolveFilter(dim: person)`; the lists read every
 *                  mandate of that person (9 Dec 2026). `vorbitor` (one mandate)
 *                  wins when both are set.
 */
export const ParliamentSpeechesSearchSchema = lazySchema(() =>
  z.object({
    view: z.enum(PARLIAMENT_STENOGRAME_VIEWS).optional().catch(undefined),
    an: yearParam(),
    camera: z.enum(["camera", "senat", "comun"]).optional().catch(undefined),
    vorbitor: z.string().trim().min(1).optional().catch(undefined),
    from: strictIsoDateParam(),
    to: strictIsoDateParam(),
    // The router reads `q=2024` as a number: it is still the words typed.
    q: z.preprocess(numberAsText, z.string().trim().min(1).max(200).optional()).catch(undefined),
    disponibilitate: stenogramAvailabilityParam(),
    // Kept a number where it is one: the address then says `persoana=29283`, and every link that carries the key
    // over writes it so too (a string of digits would be written quoted, and the server would redirect to that).
    // Digits only: a person's id is a number, and any other value would reach the API and fail there.
    persoana: z.preprocess(digitsAsNumber, z.number().int().positive().max(Number.MAX_SAFE_INTEGER).optional()).catch(undefined),
  }),
);

/** An id written as digits, as the number the router reads from an unquoted value. */
function digitsAsNumber(value: unknown): unknown {
  if (typeof value !== "string" || !/^\d{1,15}$/u.test(value.trim())) return value;
  return Number(value.trim());
}

/**
 * A number the router read out of a text key, back as the text it was typed
 * as: the one helper for every Parliament list's typed keys (`q`, `grupVot`,
 * `grup`, `judet`). The router reads values as JSON, so `?q=785` arrives as the
 * number 785, which a text field would drop. A list is read item by item
 * (`judet=[1,2]`); a number too large to come back as typed is left alone (and
 * the field drops it). The list then answers one hop, to `?q=%22785%22`.
 */
export function numberAsText(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(numberAsText);
  return typeof value === "number" &&
    Number.isFinite(value) &&
    (!Number.isInteger(value) || Number.isSafeInteger(value))
    ? String(value)
    : value;
}
export type ParliamentSpeechesSearch = LazyOutput<
  typeof ParliamentSpeechesSearchSchema
>;

/**
 * The speaker filter's URL contract: `?vorbitori=`, repeated or single.
 *
 * The VALUES are the names the transcript PRINTED, verbatim — that is the only
 * identity a sitting is guaranteed to carry, and it keeps guests, ministers and
 * anyone the source printed no mandate for just as filterable as resolved
 * members. Names are therefore never comma-split (a printed name may hold one)
 * and never case-folded: a name that does not occur in the sitting simply
 * matches nothing, which the reader states rather than hides.
 *
 * Lenient like every other search param here — non-strings, blanks, duplicates
 * and absurd lengths are dropped, and the param never throws.
 */
const MAX_SPEAKER_NAME_CHARS = 200;

function parseSpeakerFilterParam(value: unknown): string[] | undefined {
  const candidates = Array.isArray(value) ? value : [value];
  const collected: string[] = [];
  const seen = new Set<string>();

  for (const candidate of candidates) {
    if (typeof candidate !== "string") continue;
    const trimmed = candidate.trim();
    if (!trimmed || trimmed.length > MAX_SPEAKER_NAME_CHARS) continue;
    if (seen.has(trimmed)) continue;
    seen.add(trimmed);
    collected.push(trimmed);
  }

  return collected.length > 0 ? collected : undefined;
}

/**
 * `.optional()` on the OUTSIDE is load-bearing, not decoration: a preprocessed
 * param takes `unknown` as its input type, and without it the router would
 * infer `vorbitori` as a REQUIRED search key — forcing every existing link into
 * the reader (member records, speech detail, sitting cards) to pass a filter it
 * knows nothing about.
 */
const optionalSpeakerNamesParam = () =>
  z
    .preprocess(parseSpeakerFilterParam, z.array(z.string()).optional())
    .catch(undefined)
    .optional();

/**
 * Search params for the sitting reader
 * (/parlament/stenograme/sedinte/$sessionKey).
 *   - `interventie` — the contribution to highlight and scroll to. Accepts a
 *     CANONICAL `canon:` key or a LEGACY `cdep:`/`senat:` key: a legacy deep
 *     link resolves through the server's speech_redirects, so old shared URLs
 *     keep landing on the right place in the document.
 *   - `vorbitori` — printed speaker names to narrow the reading to. A filtered
 *     reading is an EXCERPT, not the record, so the state is in the URL: what a
 *     reader shares must be exactly what they were looking at, filter included.
 *
 * There is deliberately NO free-text param: find-in-document was a reading aid
 * over an already-loaded document, and pushing every keystroke through the
 * router would rewrite history while the reader types.
 */
export const ParliamentStenogramReaderSearchSchema = lazySchema(() =>
  z.object({
    interventie: z.string().trim().min(1).optional().catch(undefined),
    vorbitori: optionalSpeakerNamesParam(),
  }),
);
export type ParliamentStenogramReaderSearch = LazyOutput<
  typeof ParliamentStenogramReaderSearchSchema
>;

// ── plenary agenda (ordinea de zi) ───────────────────────────────────────────
