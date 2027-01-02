import { i18n } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import type { SupportedLocale } from "@/lib/i18n";
import type {
  ParliamentMember,
  MemberVoteChoice,
  VoteChamber,
  VoteOutcome,
  VoteType,
} from "@/schemas/parliament";

/**
 * The `Intl` tag of a page language. English is day-first (en-GB), the order
 * the Romanian dates are written in. The formatters below take the language as
 * an optional last argument and default to Romanian, which the pages that
 * still print only Romanian rely on.
 */
export function parliamentIntlLocale(locale: SupportedLocale = "ro"): string {
  return locale === "en" ? "en-GB" : "ro-RO";
}

/**
 * A record's title in the page's language. Where the source served none, the
 * mapper keeps a Romanian placeholder in `title` and sets `titleMissing`; the
 * page prints its own placeholder instead.
 */
export function getRecordTitle(record: {
  readonly title: string;
  readonly titleMissing?: boolean;
}): string {
  return record.titleMissing ? i18n._(msg`(fără titlu)`) : record.title;
}

/** A name the source did not serve (a member or a group on a vote), said in the page's language. */
export function getRecordName(name: string, missing: boolean | undefined): string {
  return missing ? i18n._(msg`Necunoscut`) : name;
}

/** A bill step the source left undescribed, said in the page's language. */
export function getStepDescription(step: {
  readonly description: string;
  readonly descriptionMissing?: boolean;
}): string {
  return step.descriptionMissing ? i18n._(msg`Etapă procedurală`) : step.description;
}

export function formatMemberName(firstName: string, lastName: string): string {
  return `${firstName} ${lastName}`;
}

export function formatMemberMandatePeriod(
  mandateStart?: string,
  mandateEnd?: string,
  locale: SupportedLocale = "ro",
): string {
  const formatDay = (iso: string) =>
    new Intl.DateTimeFormat(parliamentIntlLocale(locale), {
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    }).format(new Date(`${iso.slice(0, 10)}T00:00:00Z`));
  const present = i18n._(msg`Prezent`);

  if (!mandateStart) {
    if (!mandateEnd) return present;
    const end = formatDay(mandateEnd);
    return i18n._(msg`Încheiat la ${end}`);
  }

  const start = formatDay(mandateStart);

  if (!mandateEnd) {
    return `${start} – ${present}`;
  }

  return `${start} – ${formatDay(mandateEnd)}`;
}

/** „2016–2020" for the legislature that began in `start`: four years, but for the first one, 1990–1992. */
function legislatureSpan(start: number): string {
  return `${start}–${start === 1990 ? 1992 : start + 4}`;
}

/**
 * The period on a member's career cards. The API gives no end date for the members of past legislatures: they get
 * their legislature, read from the mandate key (`2:2016:33`), never „Prezent" (owner, 25 Dec 2026).
 */
export function formatMemberCareerPeriod(
  member: Pick<ParliamentMember, "memberId" | "isCurrent" | "mandateStart" | "mandateEnd" | "mandateEndDate">,
  locale: SupportedLocale = "ro",
): string {
  const end = member.mandateEndDate ?? member.mandateEnd;
  if (member.isCurrent !== false || end) return formatMemberMandatePeriod(member.mandateStart, end, locale);
  const start = Number(/^\d+:(\d{4}):/u.exec(member.memberId)?.[1]);
  if (!start) return i18n._(msg`Mandat încheiat`);
  const legislature = legislatureSpan(start);
  return i18n._(msg`Legislatura ${legislature}`);
}

export function getChamberLabel(chamber: "camera" | "senat"): string {
  switch (chamber) {
    case "camera":
      return i18n._(msg`Camera Deputaților`);
    case "senat":
      return i18n._(msg`Senat`);
  }
}

export function getChamberShortLabel(chamber: "camera" | "senat"): string {
  return chamber === "camera"
    ? i18n._(msg({ message: "Camera", context: "chamber of deputies, short" }))
    : i18n._(msg`Senat`);
}

/**
 * Label for the assembly that held a VOTE — includes joint sittings, which the
 * member-facing `getChamberLabel` never sees. "Camerele reunite" is the
 * Constitution's own phrase (art. 65) for the two chambers sitting together.
 */
export function getVoteChamberLabel(
  chamber: "camera" | "senat" | "comun",
): string {
  switch (chamber) {
    case "comun":
      return i18n._(msg`Camerele reunite`);
    default:
      return getChamberLabel(chamber);
  }
}

export function getVoteChamberShortLabel(
  chamber: "camera" | "senat" | "comun",
): string {
  return chamber === "comun" ? i18n._(msg`Camerele reunite`) : getChamberShortLabel(chamber);
}

/**
 * Route param for `/parlament/voturi/$chamber/$voteId`, which accepts only
 * camera|senat. A joint sitting's detail page lives under `camera` — the
 * chamber segment is presentational, the vote is fetched by its key alone.
 */
export function toVoteDetailChamberParam(
  chamber: "camera" | "senat" | "comun",
): "camera" | "senat" {
  return chamber === "senat" ? "senat" : "camera";
}

export function getMemberChamberRoleLabel(chamber: "camera" | "senat"): string {
  return chamber === "camera" ? i18n._(msg`deputat`) : i18n._(msg`senator`);
}

export function formatMemberSalutation(member: ParliamentMember): string {
  return member.lastName;
}

export function getVoteTypeLabel(voteType: VoteType): string {
  return voteType === "deschis" ? i18n._(msg`Vot deschis`) : i18n._(msg`Vot secret`);
}

export function getMemberVoteChoiceLabel(choice: MemberVoteChoice): string {
  switch (choice) {
    case "pentru":
      return i18n._(msg`Pentru`);
    case "impotriva":
      return i18n._(msg`Împotrivă`);
    case "abtinere":
      return i18n._(msg`Abținere`);
    case "nu_a_votat":
      return i18n._(msg`Nu a votat`);
  }
}

export function getOutcomeVariant(
  outcome: VoteOutcome,
): "default" | "secondary" | "destructive" | "outline" {
  switch (outcome) {
    case "adoptat":
      return "default";
    case "respins":
      return "destructive";
    case "egalitate":
    case "necunoscut":
      return "outline";
  }
}

/**
 * Badge wording for a DIVISION's tally — not the bill's fate.
 *
 * "Adoptat" / "Respins" were the old labels, and they were wrong: the underlying
 * value is (pentru > impotriva), so a chamber voting to REJECT a bill produced
 * an "Adoptat" badge — on 2,995 of the 3,009 divisions the data itself calls a
 * final rejection. Whether the BILL passed is answered by voteLinks.role.
 */
export function getOutcomeLabel(outcome: VoteOutcome): string {
  switch (outcome) {
    case "adoptat":
      return i18n._(msg`Majoritate pentru`);
    case "respins":
      return i18n._(msg`Majoritate împotrivă`);
    case "egalitate":
      return i18n._(msg`Egalitate`);
    case "necunoscut":
      return i18n._(msg`Rezultat nepublicat`);
  }
}

/** A count of a vote's tally, or a dash where the source published none: our zero must not read as a counted one. */
export function printedCount(count: number, isMissing: boolean | undefined): string {
  return isMissing ? "–" : String(count);
}

/**
 * The tally read out as a sentence, under the vote page's counts. The same words
 * the API mapper writes into `outcomeLabel` (`OUTCOME_LABEL`), here in the page's
 * language: literally true of every division, including the rejection motions.
 */
export function getVoteOutcomeSentence(outcome: VoteOutcome): string {
  switch (outcome) {
    case "adoptat":
      return i18n._(msg`Mai multe voturi „pentru” decât „împotrivă”`);
    case "respins":
      return i18n._(msg`Mai multe voturi „împotrivă” decât „pentru”`);
    case "egalitate":
      return i18n._(msg`Voturi „pentru” și „împotrivă” în număr egal`);
    case "necunoscut":
      return i18n._(msg`Rezultatul votului nu a fost publicat`);
  }
}

/** Which chamber adopted the bill, for one chamber's vote makes no law, and whose record says it (`adoptionRecordOf`). */
export function getAdoptionSentence(chamber: VoteChamber, site: string): string {
  return chamber === "senat"
    ? i18n._(msg`Adoptat de Senat, potrivit fișei proiectului pe ${site}`)
    : i18n._(msg`Adoptat de Camera Deputaților, potrivit fișei proiectului pe ${site}`);
}

/** Accent / border color for vote cards — adoptat vs respins vs no result. */
export function getVoteOutcomeAccentColor(outcome: VoteOutcome): string {
  switch (outcome) {
    case "egalitate":
    case "necunoscut":
      return "var(--parliament-muted)";
    case "adoptat":
      return "var(--parliament-commons-fill)";
    case "respins":
      return "var(--parliament-senate-fill)";
  }
}

/** Left accent on member result cards — by individual vote choice */
export function getVoteChoiceAccentColor(choice: MemberVoteChoice): string {
  switch (choice) {
    case "pentru":
      return "var(--parliament-commons-fill)";
    case "impotriva":
      return "var(--parliament-senate-fill)";
    case "abtinere":
      return "var(--parliament-muted)";
    case "nu_a_votat":
      return "var(--parliament-border)";
  }
}

/**
 * Short calendar date of a vote ("15 mai 2026"). DATE-ONLY on purpose: the source
 * column (`parliament.votes.vote_date`) is a DATE, so the client stamps midnight
 * to build a timestamp. Printing that midnight as "14:30"-style clock time would
 * invent a sitting time the source never recorded. Pinned to UTC on the date part
 * for the same reason as `formatVoteDayLong`.
 */
export function formatVoteDate(isoDate: string): string {
  return new Intl.DateTimeFormat("ro-RO", {
    dateStyle: "medium",
    timeZone: "UTC",
  }).format(new Date(`${isoDate.slice(0, 10)}T00:00:00Z`));
}

/**
 * Format ONLY the calendar date of an ISO value ("20 martie 2026"), pinned to
 * UTC on the date part. Vote `heldAt` values are date-only timestamps stamped
 * `T00:00:00+03:00` — formatting them in browser-local time shifts the day for
 * users west of Bucharest (a UTC browser shows 19 March for a 20 March vote).
 */
export function formatVoteDayLong(
  isoDate: string,
  locale: SupportedLocale = "ro",
): string {
  return new Intl.DateTimeFormat(parliamentIntlLocale(locale), {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${isoDate.slice(0, 10)}T00:00:00Z`));
}

/**
 * When the data was loaded, in Romanian time: the header is rendered on the
 * server as well as in the browser, and the two must print the same clock.
 */
export function formatSyncDate(
  isoDate: string,
  locale: SupportedLocale = "ro",
): string {
  return new Intl.DateTimeFormat(parliamentIntlLocale(locale), {
    dateStyle: "long",
    timeStyle: "short",
    timeZone: "Europe/Bucharest",
  }).format(new Date(isoDate));
}

/** Share of chamber seats highlighted by the current filters. */
export function formatSeatSharePercent(
  activeCount: number,
  totalSeats: number,
  locale: SupportedLocale = "ro",
): string {
  if (totalSeats <= 0) {
    return "—";
  }

  const ratio = activeCount / totalSeats;
  const percent = ratio * 100;
  const maximumFractionDigits = ratio > 0 && ratio < 0.01 ? 1 : 0;

  return `${new Intl.NumberFormat(parliamentIntlLocale(locale), {
    minimumFractionDigits: 0,
    maximumFractionDigits,
  }).format(percent)}%`;
}

/**
 * A vote's day and, where the chamber printed one, its hour: „29 aprilie 2020, ora 13:20". With the title, this is how a
 * vote is named (owner, 25 Dec 2026). The API's `divisionNumber` is not read: our loader counts it, newest vote first,
 * so the same vote gets another number with every new one, and no chamber knows it.
 *
 * The day is a DATE column; the hour comes from the timestamp the chamber PRINTED (`heldAtSourceText`), read as text
 * (`formatVotePrintedClock`), never through a `Date`. Without the source text the day stands alone, and a vote the API
 * serves no date for gets no date and no hour.
 */
export function formatVoteMoment(vote: { readonly heldAt: string | null; readonly heldAtSourceText?: string }, locale: SupportedLocale = "ro"): string {
  if (!vote.heldAt) return i18n._(UNDATED_VOTE_LABEL);
  const day = formatVoteDayLong(vote.heldAt, locale);
  const clock = formatVotePrintedClock(vote.heldAtSourceText);
  return clock ? i18n._(msg`${day}, ora ${clock}`) : day;
}

/** A vote the API serves no date for, in the page's language (the vote cards of a member page print it). */
export const UNDATED_VOTE_LABEL = msg`Fără dată publicată`;

/**
 * The shape the chambers actually print a division timestamp in: `20.12.2023
 * 16:16`. Measured on live data 2026-08-05 — all 14,158 rows that carry the
 * field match it exactly, and none deviates. Re-validate at full scale.
 */
const PRINTED_VOTE_TIMESTAMP = /^(\d{2})\.(\d{2})\.(\d{4}) (\d{2}):(\d{2})$/u;

/**
 * The clock time as the CHAMBER printed it, or nothing.
 *
 * This reads the hour out of the source string rather than off a Date, and that
 * is the whole point: `heldAt` is a DATE column parsed from this string's date
 * prefix, so it carries no time, and constructing a Date to format would stamp
 * a midnight of our own and then shift it into the reader's timezone — moving a
 * 09:30 Bucharest division to 06:30 for a UTC-3 reader, and across the day
 * boundary for some. The printed time is a source fact and stays one.
 *
 * A string that does not match the measured shape yields undefined, so a source
 * that changes format costs us the time rather than publishing a mis-sliced one.
 * There is deliberately NO cross-check against `heldAt` here: `heldAt` is
 * derived from this same string, so agreement would be true by construction and
 * would corroborate nothing.
 */
export function formatVotePrintedClock(
  sourceText: string | undefined,
): string | undefined {
  if (!sourceText) return undefined;
  const match = PRINTED_VOTE_TIMESTAMP.exec(sourceText.trim());
  if (!match) return undefined;
  // The shape check alone is not a validity check: "20.12.2023 29:99" matches
  // the pattern. Publishing "29:99" as a chamber's sitting time would be
  // printing garbage in the source's voice, so the numbers are checked too.
  const hours = Number(match[4]);
  const minutes = Number(match[5]);
  if (hours > 23 || minutes > 59) return undefined;
  return `${match[4]}:${match[5]}`;
}

export function formatBillUpdatedAt(
  isoDate: string,
  locale: SupportedLocale = "ro",
): string {
  // `bills.last_event_date` is a DATE. Its midnight is an implementation detail,
  // not the time an event happened, so never publish it as a sourced clock time.
  return formatBillDate(isoDate, locale);
}

export function formatBillDate(
  isoDate: string,
  locale: SupportedLocale = "ro",
): string {
  return new Intl.DateTimeFormat(parliamentIntlLocale(locale), {
    day: "numeric",
    month: "long",
    year: "numeric",
    // A date-only value: printed in UTC, the day it names, on the server and
    // in every browser alike.
    timeZone: "UTC",
  }).format(new Date(`${isoDate.slice(0, 10)}T00:00:00Z`));
}

export function downloadCsv(filename: string, content: string): void {
  const blob = new Blob([content], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
