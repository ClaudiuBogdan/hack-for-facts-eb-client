import { beforeEach, describe, expect, it } from "vitest";
import {
  ParliamentBillDetailSchema,
  ParliamentGroupSchema,
  ParliamentMemberSchema,
  ParliamentVoteDetailSchema,
} from "@/schemas/parliament";
import {
  mapBillDetail,
  mapBillSummary,
  mapGroup,
  mapMember,
  mapMemberInitiatives,
  mapMemberProfile,
  mapMemberVotingHistory,
  mapParliamentVoteActivity,
  mapVoteDetail,
  mapVoteListItem,
} from "./parliament-mappers";
import { PARLIAMENT_BILL_QUERY, PARLIAMENT_MEMBER_PROFILE_QUERY, PARLIAMENT_VOTE_QUERY, PARLIAMENT_VOTES_QUERY } from "./parliament-queries";
import type {
  RawParliamentBillDetail,
  RawParliamentBillSummary,
  RawParliamentGroup,
  RawParliamentMember,
  RawParliamentVoteDetail,
  RawParliamentVoteListNode,
} from "./parliament-queries";
import {
  __resetVoteSummaryCache,
  getMemberJudetCache,
  lookupVoteSummary,
} from "./vote-summary-cache";

beforeEach(() => __resetVoteSummaryCache());

const udmrSenat: RawParliamentGroup = {
  groupId: "udmr-senat",
  chamber: "senat",
  name: "UDMR",
  memberCount: 10,
};

const abrudean: RawParliamentMember = {
  mandateKey: "1:2024:1",
  chamber: "senat",
  legislature: "2024",
  fullName: "Abrudean Mircea",
  groupName: "PNL",
  constituencyName: "CLUJ",
  birthDate: "1980-02-03",
};

describe("mapGroup", () => {
  it("maps a UDMR Senate group with derived colour (golden: 10 members)", () => {
    const group = mapGroup(udmrSenat);
    expect(() => ParliamentGroupSchema.parse(group)).not.toThrow();
    expect(group).toMatchObject({
      groupId: "udmr-senat",
      name: "UDMR",
      chamber: "senat",
      memberCount: 10,
      color: "#00843D", // UDMR brand green (user-authoritative, from the resolver)
    });
  });
});

describe("mapMember", () => {
  it("splits the name, folds the county, and derives groupId", () => {
    const member = mapMember(abrudean);
    expect(() => ParliamentMemberSchema.parse(member)).not.toThrow();
    expect(member).toMatchObject({
      memberId: "1:2024:1",
      lastName: "Abrudean",
      firstName: "Mircea",
      chamber: "senat",
      groupId: "pnl-senat",
      groupName: "PNL",
      judetSlug: "cluj",
      judetName: "CLUJ",
    });
  });

  it("surfaces the server profileUrl as contact.website (Gap 4)", () => {
    const member = mapMember({
      ...abrudean,
      profileUrl:
        "https://www.cdep.ro/ords/pls/parlam/structura2015.mp?idm=1&cam=1&leg=2024",
    });
    expect(member.contact?.website).toBe(
      "https://www.cdep.ro/ords/pls/parlam/structura2015.mp?idm=1&cam=1&leg=2024",
    );
  });

  it("omits contact when profileUrl is absent or not an http(s) URL", () => {
    expect(mapMember(abrudean).contact).toBeUndefined();
    expect(
      mapMember({ ...abrudean, profileUrl: "not-a-url" }).contact,
    ).toBeUndefined();
  });

  it("surfaces cvPdfUrl as contact.cvUrl (C3)", () => {
    const member = mapMember({
      ...abrudean,
      cvPdfUrl: "https://www.cdep.ro/cv/1.pdf",
    });
    expect(member.contact?.cvUrl).toBe("https://www.cdep.ro/cv/1.pdf");
  });

  it("maps committeeMemberships → committees (C2), keeping opaque keys", () => {
    const member = mapMember({
      ...abrudean,
      committeeMemberships: [
        {
          membershipKey: "senat:buget|2024#1:2024:1",
          committee: {
            committeeKey: "senat:buget|2024",
            chamber: "senat",
            name: "Comisia pentru buget",
            sourceUrl: "https://www.senat.ro/c1",
          },
          member: null,
          role: "presedinte",
          joinedDate: "2024-12-20",
          leftDate: null,
          isBureau: true,
          sourceUrl: "https://www.senat.ro/c1",
        },
      ],
    });
    expect(member.committees).toHaveLength(1);
    expect(member.committees?.[0]).toMatchObject({
      membershipKey: "senat:buget|2024#1:2024:1",
      role: "presedinte",
      isBureau: true,
      committee: {
        committeeKey: "senat:buget|2024",
        name: "Comisia pentru buget",
      },
    });
    // No `member` ref on the member-side mapping.
    expect(member.committees?.[0]?.member).toBeUndefined();
  });
});

// ── golden anchor: Legea 423/2023 ↔ vote cdep:29892, 275/277 ────────────────

const goldenVoteDetail: RawParliamentVoteDetail = {
  voteKey: "cdep:29892",
  chamber: "camera_deputatilor",
  voteDate: "2022-05-04",
  title:
    "Proiect de Lege pentru aprobarea Ordonanţei de urgenţă a Guvernului nr.21/2012",
  outcome: "adoptat",
  billKey: "12760",
  tally: { pentru: 275, impotriva: 0, abtinere: 1, nuAVotat: 1, present: 277 },
  groupBreakdown: [
    {
      groupName: "PNL",
      pentru: 100,
      impotriva: 0,
      abtinere: 0,
      nuAVotat: 0,
      conflicting: 0,
      unknown: 0,
    },
    {
      groupName: "UDMR",
      pentru: 20,
      impotriva: 0,
      abtinere: 1,
      nuAVotat: 0,
      conflicting: 0,
      unknown: 0,
    },
  ],
  ballots: {
    edges: [
      {
        node: {
          positionKey: "cdep:29892#native:12",
          rowIndex: 0,
          memberName: "Gabriel Andronache",
          groupName: "PNL",
          choice: "pentru",
          positionStatus: "confirmed",
          observationCount: 1,
          observedChoices: ["pentru"],
          mandateKey: "2:2020:12",
          matchMethod: "exact_token_set",
          constituencyName: "BRAŞOV",
        },
      },
    ],
    pageInfo: { hasNextPage: true, endCursor: "x" },
  },
};

describe("mapVoteDetail (golden anchor)", () => {
  it("maps tally 275/277 and the ballot/breakdown shape", () => {
    const detail = mapVoteDetail(goldenVoteDetail);
    expect(() => ParliamentVoteDetailSchema.parse(detail)).not.toThrow();
    expect(detail.voteId).toBe("cdep:29892");
    expect(detail.chamber).toBe("camera");
    expect(detail.outcome).toBe("adoptat");
    expect(detail.tally).toEqual({
      pentru: 275,
      impotriva: 0,
      abtinere: 1,
      nuAVotat: 1,
    });
    expect(detail.groupBreakdown[0]).toMatchObject({
      groupId: "pnl-camera_deputatilor",
      pentru: 100,
    });
    expect(detail.memberVotes[0]).toMatchObject({
      memberId: "2:2020:12",
      memberName: "Gabriel Andronache",
      choice: "pentru",
    });
  });

  it("carries the API's mark of a list that does not match the result, and only a set one", () => {
    expect(mapVoteDetail({ ...goldenVoteDetail, tallyMismatch: true }).tallyMismatch).toBe(true);
    expect(mapVoteDetail({ ...goldenVoteDetail, tallyMismatch: false })).not.toHaveProperty("tallyMismatch");
    expect(mapVoteDetail(goldenVoteDetail)).not.toHaveProperty("tallyMismatch");
  });

  it("marks a vote without published counts, and only such a vote: a published zero is a zero", () => {
    const withCounts = (pentru: number | null, impotriva: number | null) =>
      mapVoteDetail({ ...goldenVoteDetail, outcome: null, tallyRelation: null, tally: { ...goldenVoteDetail.tally, pentru, impotriva } } as unknown as Parameters<typeof mapVoteDetail>[0]);
    expect(withCounts(null, null)).toMatchObject({ tallyMissing: true, outcome: "necunoscut" });
    expect(withCounts(0, 0)).not.toHaveProperty("tallyMissing");
    expect(withCounts(0, 12)).not.toHaveProperty("tallyMissing");
  });

  it("carries the records of one bill, so that a page can count bills and not records", () => {
    const bill = { billKey: "21740", title: "Un proiect", plxNumber: "264", plxYear: 2024, senateNumber: null, senateYear: null, dossierBillKeys: ["21740", "senat:185-2024"] };
    const links = mapVoteDetail({ ...goldenVoteDetail, voteLinks: [{ role: "final_adoption", resolutionStatus: "linked", billKey: "21740", bill }] }).billLinks;
    expect(links[0]?.dossierBillIds).toEqual(["21740", "senat:185-2024"]);
  });

  it("prints a Senate reference with one L, whichever way the API holds the number", () => {
    // The Senate's own record holds "337", the Chamber's record of the same bill "L337".
    const reference = (senateNumber: string) =>
      mapVoteDetail({
        ...goldenVoteDetail,
        chamber: "senat",
        voteLinks: [{ role: null, resolutionStatus: "linked", billKey: "21864", bill: { title: "Un proiect", plxNumber: "406", plxYear: 2024, senateNumber, senateYear: 2024 } }],
      } as unknown as Parameters<typeof mapVoteDetail>[0]).billLinks?.map((link) => link.billNumber);
    expect(reference("L337")).toEqual(["L337/2024"]);
    expect(reference("337")).toEqual(["L337/2024"]);
  });

  it("primes the vote-summary cache so sync getters resolve", () => {
    mapVoteDetail(goldenVoteDetail);
    expect(lookupVoteSummary("camera", "cdep:29892")?.tally.pentru).toBe(275);
  });

  it("carries only a valid official vote source URL", () => {
    expect(
      mapVoteDetail({
        ...goldenVoteDetail,
        sourceUrl: "https://www.cdep.ro/pls/steno/evot2015.nominal?idv=29892",
      }).sourceUrl,
    ).toBe("https://www.cdep.ro/pls/steno/evot2015.nominal?idv=29892");
    expect(
      mapVoteDetail({ ...goldenVoteDetail, sourceUrl: "not-a-url" }).sourceUrl,
    ).toBeUndefined();
  });

  it("primes the member→județ cache from ballot constituencyName (vote-detail județ column)", () => {
    mapVoteDetail(goldenVoteDetail);
    expect(getMemberJudetCache()["2:2020:12"]).toBe("BRAŞOV");
  });

  // D2: the live module retains cursor fallback above the measured 500-row bound
  // and hands mapVoteDetail the FULL assembled edge set — verify the mapper
  // emits one memberVote per ballot (no truncation in the mapping itself).
  it("maps every assembled ballot to a memberVote (>200, no truncation)", () => {
    const edges = Array.from({ length: 277 }, (_, i) => ({
      node: {
        positionKey: `cdep:29892#native:${String(i)}`,
        rowIndex: i,
        memberName: `Member ${i}`,
        groupName: "PNL",
        choice: "pentru" as const,
        positionStatus: "confirmed",
        observationCount: 1,
        observedChoices: ["pentru"],
        mandateKey: `2:2024:${i}`,
        matchMethod: "exact_token_set",
        constituencyName: "CLUJ",
      },
    }));
    const detail = mapVoteDetail({
      ...goldenVoteDetail,
      ballots: { edges, pageInfo: { hasNextPage: false, endCursor: null } },
    });
    expect(detail.memberVotes).toHaveLength(277);
    expect(detail.memberVotes[276]).toMatchObject({ memberId: "2:2024:276" });
  });

  it("keeps conflicting observations out of effective vote choices", () => {
    const detail = mapVoteDetail({
      ...goldenVoteDetail,
      groupBreakdown: [
        {
          groupName: "PNL",
          pentru: 0,
          impotriva: 0,
          abtinere: 0,
          nuAVotat: 0,
          conflicting: 1,
          unknown: 0,
        },
      ],
      ballots: {
        edges: [
          {
            node: {
              ...goldenVoteDetail.ballots.edges[0]!.node,
              choice: null,
              positionStatus: "conflicting_choice",
              observationCount: 2,
              observedChoices: ["pentru", "impotriva"],
            },
          },
        ],
        pageInfo: { hasNextPage: false, endCursor: null },
      },
    });

    expect(detail.groupBreakdown[0]).toMatchObject({ conflicting: 1 });
    expect(detail.memberVotes[0]).toMatchObject({
      positionStatus: "conflicting_choice",
      observationCount: 2,
      observedChoices: ["pentru", "impotriva"],
    });
    expect(detail.memberVotes[0]?.choice).toBeUndefined();
  });
});

describe("mapVoteListItem", () => {
  const node: RawParliamentVoteListNode = {
    voteKey: "cdep:1",
    chamber: "camera_deputatilor",
    voteDate: "2026-06-10",
    title: "X",
    outcome: "respins",
    billKey: null,
    tally: { pentru: 1, impotriva: 2, abtinere: 0, nuAVotat: 0, present: 3 },
  };

  it("keeps no number of the vote: the API's is our loader's count, not the chamber's", () => {
    const served = { ...node, divisionNumber: 7 };
    expect(mapVoteListItem(served)).not.toHaveProperty("divisionNumber");
    for (const query of [PARLIAMENT_VOTES_QUERY, PARLIAMENT_VOTE_QUERY, PARLIAMENT_BILL_QUERY]) expect(query).not.toContain("divisionNumber");
  });
});

describe("a law's day of promulgation", () => {
  it("is said only on the law's listed record: the two chambers print different days for some laws", () => {
    const page = (canonicalBillKey: string | null, day: string | null) =>
      mapBillDetail({ ...goldenBill, canonicalBillKey, promulgatedAt: day, promulgatedAtBasis: day ? "decree_event" : "undated_decree" }).lawMilestone;
    for (const listed of [goldenBill.billKey, null]) {
      expect(page(listed, "2023-12-20")).toMatchObject({ promulgatedAt: "2023-12-20" });
      expect(page(listed, null)).toMatchObject({ promulgationDayMissing: true });
    }
    for (const day of ["2023-12-20", null]) {
      const secondRecord = page("the-listed-record", day);
      expect(secondRecord).toMatchObject({ lawNumber: goldenBill.finalLawNumber });
      expect(secondRecord).not.toHaveProperty("promulgatedAt");
      expect(secondRecord).not.toHaveProperty("promulgationDayMissing");
    }
  });

  const law = (promulgatedAt: string | null, promulgatedAtBasis: string | null) => mapBillDetail({ ...goldenBill, promulgatedAt, promulgatedAtBasis }).lawMilestone;

  it("is the day of the decree, whichever chamber's steps gave it", () => {
    for (const basis of ["decree_event", "twin_decree_event"]) {
      expect(law("2023-12-20", basis)).toMatchObject({ promulgatedAt: "2023-12-20" });
      expect(law("2023-12-20", basis)).not.toHaveProperty("promulgationDayMissing");
    }
  });

  it("names the chamber whose steps gave the day, where the API says so", () => {
    const source = (billKey: string, promulgatedAtBasis: string) =>
      mapBillDetail({ ...goldenBill, billKey, dossierBillKeys: ["12760", "senat:379-2012"], canonicalBillKey: null, promulgatedAt: "2023-12-20", promulgatedAtBasis }).lawMilestone?.promulgatedAtSource;
    expect(source("12760", "decree_event")).toBe("camera");
    expect(source("12760", "twin_decree_event")).toBe("senat");
    expect(source("senat:379-2012", "decree_event")).toBe("senat");
    expect(source("senat:379-2012", "twin_decree_event")).toBe("camera");
    expect(source("12760", "a_later_value")).toBeUndefined();
  });

  it("counts in the law's own year or in the December before it, and otherwise nothing is said", () => {
    const signed = (finalLawYear: number, promulgatedAt: string) => mapBillDetail({ ...goldenBill, finalLawYear, promulgatedAt, promulgatedAtBasis: "decree_event" }).lawMilestone;
    expect(signed(2016, "2016-01-15")).toMatchObject({ promulgatedAt: "2016-01-15" });
    expect(signed(1998, "1997-12-31")).toMatchObject({ promulgatedAt: "1997-12-31" });
    // Law 6/2016 and Law 210/2019 as served on 26 December 2026.
    for (const [year, day] of [[2016, "2015-01-15"], [2019, "2018-11-08"], [1996, "1997-01-10"]] as const) {
      expect(signed(year, day)).not.toHaveProperty("promulgatedAt");
      expect(signed(year, day)).not.toHaveProperty("promulgationDayMissing");
    }
  });

  it("is said to be missing only where the API says the steps hold none", () => {
    for (const basis of ["undated_decree", "no_decree"]) expect(law(null, basis)).toMatchObject({ promulgationDayMissing: true });
    for (const basis of [null, "a_later_value"]) expect(law(null, basis)).not.toHaveProperty("promulgationDayMissing");
    expect(mapBillDetail(goldenBill).lawMilestone).not.toHaveProperty("promulgatedAt");
  });

  it("is not said to be missing from the Chamber's steps when only the Senate has the bill", () => {
    const undated = (billKey: string, dossierBillKeys: string[]) =>
      mapBillDetail({ ...goldenBill, billKey, dossierBillKeys, promulgatedAt: null, promulgatedAtBasis: "no_decree" }).lawMilestone;
    expect(undated("senat:639-2026", ["senat:639-2026"])).not.toHaveProperty("promulgationDayMissing");
    expect(undated("senat:379-2014", ["senat:379-2014", "14119"])).toMatchObject({ promulgationDayMissing: true });
  });
});

// ── golden bill: 12760 → Legea 423/2023 → vote cdep:29892 ──────────────────

const goldenBill: RawParliamentBillDetail = {
  billKey: "12760",
  plxNumber: "237",
  plxYear: 2012,
  senateNumber: null,
  senateYear: null,
  title: "Proiect de Lege pentru aprobarea OUG nr.21/2012",
  finalLawNumber: "423",
  finalLawYear: 2023,
  statusText: "Lege 423/2023 29.12.2023",
  billType: "Proiect de Lege pentru aprobarea O.U.G. nr. 21/2012",
  lastEventDate: "2023-12-29",
  events: [
    {
      position: 1,
      eventDate: "2012-06-12",
      eventDateText: "12.06.2012",
      description: "- Camera Deputaţilor: | 237/12.06.2012",
      chamberCode: null,
      committee: null,
      voteIdv: null,
      docs: null,
    },
    {
      position: 16,
      eventDate: "2022-05-04",
      eventDateText: "04.05.2022",
      description: "adoptata de Camera Deputatilor",
      chamberCode: null,
      committee: null,
      voteIdv: "29892",
      docs: null,
    },
    {
      position: 31,
      eventDate: "2023-12-29",
      eventDateText: "29.12.2023",
      description: "29.12.2023 | promulgata prin Decret nr.1721/2023",
      chamberCode: null,
      committee: null,
      voteIdv: null,
      docs: null,
    },
  ],
  documents: [
    {
      url: "https://www.cdep.ro/em.pdf",
      label: "Expunerea de motive",
      kind: "pdf",
      position: 1,
    },
  ],
  initiators: [],
  relatedVotes: [
    {
      voteKey: "cdep:29892",
      chamber: "camera_deputatilor",
      voteDate: "2022-05-04",
      title: "Proiect de Lege pentru aprobarea OUG nr.21/2012",
      outcome: "adoptat",
      tally: {
        pentru: 275,
        impotriva: 0,
        abtinere: 1,
        nuAVotat: 1,
        present: 277,
      },
    },
  ],
  actLinks: [
    {
      relationshipKind: "becomes_law",
      resolutionStatus: "linked",
      confidenceLabel: "high",
      legalAct: {
        actId: "145905",
        title: "Legea nr. 423/2023",
        actType: "lege",
      },
    },
  ],
};

describe("mapBillSummary lastUpdatedAt (list path = lastEventDate)", () => {
  const base: RawParliamentBillSummary = {
    billKey: "senat:286-2026",
    plxNumber: null,
    plxYear: null,
    senateNumber: "286",
    senateYear: 2026,
    title: "Propunere legislativă X",
    finalLawNumber: null,
    finalLawYear: null,
    statusText: null,
    billType: null,
    lastEventDate: "2026-06-15",
  };

  it("uses the server lastEventDate for lastUpdatedAt (no Jan-1 fallback)", () => {
    // The bills LIST carries no events array; lastUpdatedAt must come from
    // lastEventDate so cards show the real (descending) date, not "1 ian.".
    expect(mapBillSummary(base).lastUpdatedAt).toBe(
      "2026-06-15T00:00:00+03:00",
    );
  });

  it("gives a bill with no published date no date, never 1 January of its year", () => {
    const dateless = mapBillSummary({ ...base, lastEventDate: null });
    expect(dateless.lastUpdatedAt).toBeUndefined();
    expect("lastUpdatedAt" in dateless).toBe(false);
  });
});

describe("values the source did not serve", () => {
  // The record keeps its Romanian placeholder (the search-engine head and the
  // sorts read it); the flag is what lets an English page print its own words.
  const bill: RawParliamentBillSummary = {
    billKey: "senat:286-2026",
    plxNumber: null,
    plxYear: null,
    senateNumber: "286",
    senateYear: 2026,
    title: "Propunere legislativă X",
    finalLawNumber: null,
    finalLawYear: null,
    statusText: null,
    billType: null,
    lastEventDate: "2026-06-15",
  };

  it("flags a stage label made from the location when the source printed no status", () => {
    const summary = mapBillSummary(bill);
    expect(summary.currentLocation).toBe("senat");
    expect(summary.currentStageLabel).toBe("La Senat");
    expect(summary.currentStageLabelIsFallback).toBe(true);
    const printed = mapBillSummary({ ...bill, statusText: "  în lucru  " });
    expect(printed.currentStageLabel).toBe("în lucru");
    expect("currentStageLabelIsFallback" in printed).toBe(false);
  });

  it("gives every registration number of a bill, the Senate's with one L", () => {
    expect(mapBillSummary(bill).references).toEqual(["L286/2026"]);
    expect(mapBillSummary({ ...bill, plxNumber: "406", plxYear: 2024, senateNumber: "L337", senateYear: 2024 }).references).toEqual(["PL-x 406/2024", "L337/2024"]);
    // The API serves the Senate's number as "286" or as "L214": one L is printed either way.
    expect(mapBillSummary(bill).number).toBe("L 286/2026");
    expect(mapBillSummary({ ...bill, senateNumber: "L214" }).number).toBe("L 214/2026");
    expect(mapBillSummary({ ...bill, senateYear: null }).references).toBeUndefined();
  });

  it("flags a missing bill or vote title and keeps the Romanian placeholder", () => {
    const untitled = mapBillSummary({ ...bill, title: null });
    expect(untitled.title).toBe("(fără titlu)");
    expect(untitled.titleMissing).toBe(true);
    expect("titleMissing" in mapBillSummary(bill)).toBe(false);
    const vote = mapVoteDetail({ ...goldenVoteDetail, title: null });
    expect(vote.title).toBe("(fără titlu)");
    expect(vote.titleMissing).toBe(true);
  });

  it("flags a missing group or member name on a vote", () => {
    const [ballot] = goldenVoteDetail.ballots.edges;
    const detail = mapVoteDetail({
      ...goldenVoteDetail,
      groupBreakdown: [{ ...goldenVoteDetail.groupBreakdown[0]!, groupName: null }],
      ballots: {
        ...goldenVoteDetail.ballots,
        edges: [{ node: { ...ballot!.node, memberName: null, groupName: null } }],
      },
    });
    expect(detail.groupBreakdown[0]).toMatchObject({ groupName: "Necunoscut", groupNameMissing: true });
    expect(detail.memberVotes[0]).toMatchObject({
      memberName: "Necunoscut",
      memberNameMissing: true,
      groupName: "Necunoscut",
      groupNameMissing: true,
    });
    const named = mapVoteDetail(goldenVoteDetail);
    expect("groupNameMissing" in named.groupBreakdown[0]!).toBe(false);
    expect("memberNameMissing" in named.memberVotes[0]!).toBe(false);
  });

  it("flags a step the source left undescribed", () => {
    const detail = mapBillDetail({
      ...goldenBill,
      events: [
        { ...goldenBill.events[0]!, position: 1, description: null },
        { ...goldenBill.events[0]!, position: 2, description: " 12.03.2026 | " },
        { ...goldenBill.events[0]!, position: 3, description: "înregistrat" },
      ],
    });
    expect(detail.timeline.map((step) => [step.description, step.descriptionMissing])).toEqual([
      ["Etapă procedurală", true],
      ["Etapă procedurală", true],
      ["înregistrat", undefined],
    ]);
  });
});

describe("mapBillDetail (golden anchor)", () => {
  it("derives promulgat location, summary from the law link, and real docs/votes", () => {
    const detail = mapBillDetail(goldenBill);
    expect(() => ParliamentBillDetailSchema.parse(detail)).not.toThrow();
    expect(detail.billId).toBe("12760");
    expect(detail.currentLocation).toBe("promulgat");
    expect(detail.summary).toContain("Legea nr. 423/2023");
    expect(detail.documents).toHaveLength(1);
    expect(detail.relatedVotes[0]?.voteId).toBe("cdep:29892");
  });

  it("builds a chronological timeline in position order with milestones + vote link", () => {
    const detail = mapBillDetail(goldenBill);
    // Steps render in raw position order (NOT date-sorted): 1 → 16 → 31.
    expect(detail.timeline.map((s) => s.position)).toEqual([1, 16, 31]);
    // The "adoptata de Camera" step links to its vote (cdep:${voteIdv}).
    const voteStep = detail.timeline.find((s) => s.position === 16);
    expect(voteStep?.voteId).toBe("cdep:29892");
    expect(voteStep?.isMilestone).toBe(true);
    // The promulgare step is a milestone too.
    expect(detail.timeline.find((s) => s.position === 31)?.isMilestone).toBe(
      true,
    );
    // becomes-law milestone resolved to the legal act.
    expect(detail.lawMilestone).toMatchObject({
      lawNumber: "423",
      lawYear: 2023,
      actId: "145905",
      actTitle: "Legea nr. 423/2023",
    });
  });

  it("keeps merged dossier events and documents source-qualified", () => {
    const detail = mapBillDetail({
      ...goldenBill,
      dossierBillKeys: ["12760", "senat:123-2012"],
      events: [
        {
          ...goldenBill.events[0]!,
          sourceBillKey: "12760",
          position: 1,
          description: "Camera: înregistrare",
        },
        {
          ...goldenBill.events[0]!,
          sourceBillKey: "senat:123-2012",
          position: 1,
          description: "Senat: înregistrare",
        },
      ],
      documents: [
        {
          sourceBillKey: "12760",
          url: "https://www.cdep.ro/a.pdf",
          label: "Camera",
          kind: "pdf",
          position: 1,
        },
        {
          sourceBillKey: "senat:123-2012",
          url: "https://www.senat.ro/b.pdf",
          label: "Senat",
          kind: "pdf",
          position: 1,
        },
      ],
    });

    expect(detail.timeline.map((step) => step.stepId)).toEqual([
      "ev-12760-1",
      "ev-senat:123-2012-1",
    ]);
    expect(detail.documents.map((document) => document.documentId)).toEqual([
      "12760-doc-1",
      "senat:123-2012-doc-1",
    ]);
  });

  it("takes the bill's current text from the dated steps, not from the end of the documents list", () => {
    const step = { ...goldenBill.events[0]!, sourceBillKey: "7733" };
    const adopted = {
      ...step,
      position: 2,
      eventDate: "2007-03-20",
      stepKind: "adopted",
      docs: [{ href: "https://www.senat.ro/legis/PDF/2006/06L998FS.PDF?nocache=true", kind: "pdf", text: "forma adoptată de Senat" }],
    };
    // As the API joins a bill of both chambers: the list ends with the Senate's page of opinions, under the bill's title.
    const documents = [
      { sourceBillKey: "7733", url: "https://www.cdep.ro/comisii/juridica/doc/2007/rp234.doc", label: "Raport comisie", kind: "doc", position: 12 },
      { sourceBillKey: "senat:998-2006", url: "https://www.senat.ro/LegiProiectAdmin.aspx?Cod=11741", label: "Propunere legislativă X", kind: "senate_opinions", position: 2 },
    ];
    const bill = { ...goldenBill, finalLawNumber: null, finalLawYear: null, documents };

    expect(mapBillDetail({ ...bill, events: [step, adopted] }).currentText).toEqual({
      url: "https://www.senat.ro/legis/PDF/2006/06L998FS.PDF?nocache=true",
      label: "Forma adoptată de Senat",
    });
    expect(mapBillDetail({ ...bill, events: [step] })).not.toHaveProperty("currentText");
    // `goldenBill` has a carried vote of 4 May 2022: linked as the final one, it may have adopted a newer text.
    const finalVote = [{ voteKey: "cdep:29892", role: "final_adoption", resolutionStatus: "linked" }];
    expect(mapBillDetail({ ...bill, events: [step, adopted], voteLinks: finalVote })).not.toHaveProperty("currentText");
    // The steps of that very day say it was rejected: the text stands.
    const rejected = { ...step, position: 3, eventDate: "2022-05-04", stepKind: "rejected" };
    expect(mapBillDetail({ ...bill, events: [step, adopted, rejected], voteLinks: finalVote }).currentText?.label).toBe("Forma adoptată de Senat");
    const broken = { ...adopted, docs: [{ href: "https://", kind: "pdf", text: "forma adoptată de Senat" }] };
    expect(mapBillDetail({ ...bill, events: [step, broken] })).not.toHaveProperty("currentText");
  });

  it("uses the server statusText for the stage label + classifies billType (Gap 2)", () => {
    const detail = mapBillDetail(goldenBill);
    expect(detail.currentStageLabel).toBe("Lege 423/2023 29.12.2023");
    // billType derived from the server tip_initiativa string → guvern (Proiect de Lege).
    expect(detail.billType).toBe("guvern");
  });

  it("primes related-vote summaries (tally 275) for the bill tabs", () => {
    mapBillDetail(goldenBill);
    expect(lookupVoteSummary("camera", "cdep:29892")?.tally.pentru).toBe(275);
  });
});

// ── AI metadata (C1) ─────────────────────────────────────────────────────────

const aiBillMetaBase = {
  configKey: "parliament_bill_metadata",
  promptVersion: "v3",
  schemaVersion: 1,
  model: "glm-5.2",
  validationStatus: "valid",
  confidence: "high",
  sourceUpdatedAt: "2026-06-20 22:53:03.478+00",
  privacyClass: "public",
  trustClass: "ai_generated",
};

describe("mapBillDetail aiMetadata (C1)", () => {
  it("dates a summary by when the model wrote it, in a form every browser reads, and by nothing else", () => {
    const meta = { ...aiBillMetaBase, summary: "X.", topic: null, domains: [], keywords: [], valueClass: "standard" };
    const dateOf = (sourceUpdatedAt: string | null) =>
      mapBillDetail({ ...goldenBill, aiMetadata: { ...meta, sourceUpdatedAt } }).aiMetadata?.generatedAt;
    // Safari reads no "2026-06-20 22:53:03+00": a T, and an offset with its minutes.
    expect(dateOf("2026-06-20 22:53:03.478+00")).toMatch(/^2026-06-20T22:53:03(\.\d+)?(Z|\+00:00)$/);
    expect(dateOf(null)).toBeUndefined();
    expect(dateOf("x")).toBeUndefined();
  });

  it("maps a standard bill aiMetadata and lifts valueClass to the model", () => {
    const detail = mapBillDetail({
      ...goldenBill,
      aiMetadata: {
        ...aiBillMetaBase,
        summary: "Aprobă OUG 21/2012.",
        topic: "Finanțe",
        domains: ["Finanțe publice"],
        keywords: ["oug", "aprobare"],
        valueClass: "standard",
      },
    });
    expect(detail.valueClass).toBe("standard");
    expect(detail.aiMetadata).toMatchObject({
      summary: "Aprobă OUG 21/2012.",
      topic: "Finanțe",
      domains: ["Finanțe publice"],
      keywords: ["oug", "aprobare"],
      valueClass: "standard",
      model: "glm-5.2",
    });
  });

  it("passes low_value through unchanged (render gate hides it)", () => {
    const detail = mapBillDetail({
      ...goldenBill,
      aiMetadata: {
        ...aiBillMetaBase,
        summary: null,
        topic: null,
        domains: [],
        keywords: [],
        valueClass: "low_value",
      },
    });
    expect(detail.valueClass).toBe("low_value");
    expect(detail.aiMetadata?.valueClass).toBe("low_value");
  });

  it("leaves aiMetadata/valueClass undefined when the bill has no enrichment", () => {
    const detail = mapBillDetail(goldenBill);
    expect(detail.aiMetadata).toBeUndefined();
    expect(detail.valueClass).toBeUndefined();
  });
});

describe("mapMemberVotingHistory", () => {
  it("maps choices and outcomes", () => {
    const history = mapMemberVotingHistory(
      "1:2024:1",
      [
        {
          positionKey: "senat:abc#native:1",
          voteKey: "senat:abc",
          chamber: "senat",
          voteDate: "2026-05-20",
          title: "X",
          outcome: "respins",
          choice: "impotriva",
          positionStatus: "confirmed",
          observationCount: 1,
          observedChoices: ["impotriva"],
          billKey: null,
        },
      ],
      1084,
      { hasNextPage: true, endCursor: "cursor-1" },
    );
    expect(history.total).toBe(1084);
    expect(history.hasNextPage).toBe(true);
    expect(history.endCursor).toBe("cursor-1");
    expect(history.votes[0]).toMatchObject({
      choice: "impotriva",
      outcome: "respins",
      chamber: "senat",
    });
  });
});

describe("mapMemberProfile", () => {
  it("maps control items → questions and carries the EXACT total", () => {
    const profile = mapMemberProfile({
      mandateKey: "1:2024:1",
      fullName: "Abrudean Mircea",
      constituencyName: "CLUJ",
      legislature: "2024",
      controlItems: {
        total: 137,
        items: [
          {
            itemKey: "c1",
            title: "Q",
            itemDate: "2026-04-22",
            responseEvidenceState: "observed_response",
            sourceUrl: "https://www.cdep.ro/interpelari/2026/c1",
          },
        ],
      },
      declarations: [],
    });
    expect(profile.writtenQuestions[0]).toMatchObject({
      questionId: "c1",
      status: "raspuns",
      sourceUrl: "https://www.cdep.ro/interpelari/2026/c1",
    });
    // Without the total, one page of rows reads as the complete record.
    expect(profile.writtenQuestionsTotal).toBe(137);
    expect(profile.interestDeclarations).toHaveLength(0);
    // Speeches are no longer fetched by the profile query (the intervenții tab
    // has its own cursor query) — nothing to map.
    expect(profile.spokenContributions).toBeUndefined();
  });

  it("preserves the declaration fileUrl (the link IS the declaration)", () => {
    const profile = mapMemberProfile({
      mandateKey: "1:2024:1",
      fullName: "Abrudean Mircea",
      constituencyName: "CLUJ",
      legislature: "2024",
      controlItems: { total: 0, items: [] },
      declarations: [
        {
          declarationType: "interese",
          declarationDate: "2026-06-01",
          label: "Declarație de interese 2026",
          fileUrl: "https://www.cdep.ro/declaratii/2026/1.pdf",
        },
      ],
    });
    expect(profile.interestDeclarations[0]).toMatchObject({
      category: "Declarație de interese 2026",
      fileUrl: "https://www.cdep.ro/declaratii/2026/1.pdf",
    });
  });

  it("does not fabricate epoch dates when source dates are absent", () => {
    const profile = mapMemberProfile({
      mandateKey: "1:2024:1",
      fullName: "Abrudean Mircea",
      constituencyName: "CLUJ",
      legislature: "2024",
      controlItems: {
        total: 1,
        items: [
          {
            itemKey: "c1",
            title: "Întrebare fără dată",
            itemDate: null,
            responseEvidenceState: "no_response_observed",
          },
        ],
      },
      declarations: [
        {
          declarationType: "interese",
          declarationDate: null,
          label: null,
          fileUrl: "https://www.cdep.ro/declaratii/1.pdf",
        },
      ],
    });

    expect(profile.writtenQuestions[0]?.submittedAt).toBeUndefined();
    expect(profile.interestDeclarations[0]?.registeredAt).toBeUndefined();
  });

  it.each([
    ["observed_response", "raspuns"],
    ["no_response_observed", undefined],
    ["parse_incomplete", undefined],
    ["not_extracted", undefined],
    ["a_state_added_later", undefined],
    [null, undefined],
    [undefined, undefined],
  ])("labels a question whose answer evidence is %s as %s", (responseEvidenceState, status) => {
    const profile = mapMemberProfile({
      mandateKey: "2:2024:1",
      fullName: null,
      constituencyName: null,
      legislature: "2024",
      controlItems: { total: 1, items: [{ itemKey: "c1", title: "Q", itemDate: null, responseEvidenceState }] },
      declarations: [],
    });
    expect(profile.writtenQuestions).toHaveLength(1);
    expect(profile.writtenQuestions[0]?.status).toBe(status);
  });

  it.each([
    ["question", "no_response_observed"],
    ["interpellation", "no_response_observed"],
    ["interpellation_pm", "no_response_observed"],
    ["political_declaration", "no_response_observed"],
    // The Senate lists declarations with the questions; none asks for an answer.
    ["political_declaration", "observed_response"],
  ])("says nothing of a %s with %s", (controlType, responseEvidenceState) => {
    const profile = mapMemberProfile({
      mandateKey: "1:2024:1",
      fullName: null,
      constituencyName: null,
      legislature: "2024",
      controlItems: { total: 1, items: [{ itemKey: "c1", controlType, title: "Q", itemDate: null, responseEvidenceState }] },
      declarations: [],
    });
    expect(profile.writtenQuestions).toHaveLength(1);
    expect(profile.writtenQuestions[0]?.status).toBeUndefined();
  });

  it("asks for the recorded answer, never for the way the question was put", () => {
    // `responseStatus` holds the source's „Mod adresare” („în scris”): it says nothing about an answer.
    expect(PARLIAMENT_MEMBER_PROFILE_QUERY).toContain("responseEvidenceState");
    expect(PARLIAMENT_MEMBER_PROFILE_QUERY).not.toContain("responseStatus");
  });

  it("maps control-item aiMetadata onto the written question (C1)", () => {
    const profile = mapMemberProfile({
      mandateKey: "1:2024:1",
      fullName: "Abrudean Mircea",
      constituencyName: "CLUJ",
      legislature: "2024",
      controlItems: {
        total: 1,
        items: [
          {
            itemKey: "c1",
            title: "Q",
            itemDate: "2026-04-22",
            responseEvidenceState: "no_response_observed",
            aiMetadata: {
              summary: "Rezumat AI.",
              policyDomains: ["Sănătate"],
              issueTypes: ["solicitare"],
              urgency: "medie",
              keywords: ["spital"],
              configKey: "parliament_control_item_metadata",
              promptVersion: "v2",
              schemaVersion: 1,
              model: "glm-5.2",
              validationStatus: "valid",
              confidence: "medium",
              sourceUpdatedAt: "2026-06-19 05:42:00.1+00",
              privacyClass: "public",
              trustClass: "ai_generated",
            },
          },
        ],
      },
      declarations: [],
    });
    expect(profile.writtenQuestions[0]?.aiMetadata).toMatchObject({
      summary: "Rezumat AI.",
      policyDomains: ["Sănătate"],
      issueTypes: ["solicitare"],
      urgency: "medie",
      keywords: ["spital"],
    });
  });
});

describe("mapMemberInitiatives", () => {
  it("maps a paginated page, preserves server order, and computes pagination", () => {
    const list = mapMemberInitiatives(
      "2:2024:235",
      {
        total: 116,
        initiatives: [
          {
            initiativeKey: "2:2024:235:initiative:23301",
            billKey: "23301",
            title: "Propunere legislativă A",
            status: "în dezbatere",
            registrationDate: "2026-05-27",
            promulgatedLawNumber: null,
            promulgatedLawYear: null,
          },
          {
            initiativeKey: "2:2024:235:initiative:23292",
            billKey: null,
            title: "Propunere legislativă B",
            status: "Lege 100/2025",
            registrationDate: "2026-05-26",
            promulgatedLawNumber: "100",
            promulgatedLawYear: 2025,
          },
        ],
      },
      1,
      10,
    );
    expect(list.total).toBe(116);
    expect(list.totalPages).toBe(12); // ceil(116/10)
    expect(list.page).toBe(1);
    // Server order preserved (2026-05-27 before 2026-05-26 — no client re-sort).
    expect(list.initiatives.map((i) => i.initiativeId)).toEqual([
      "2:2024:235:initiative:23301",
      "2:2024:235:initiative:23292",
    ]);
    expect(list.initiatives[0]).toMatchObject({
      title: "Propunere legislativă A",
      registeredAt: "2026-05-27T00:00:00+03:00",
      billId: "23301",
    });
    expect(list.initiatives[1]).toMatchObject({
      promulgatedLawNumber: "100",
      promulgatedLawYear: 2025,
    });
  });
});

/**
 * A page the server renders from its own read (gsc-duplicates-20261207) hydrates the mapped record without the
 * browser ever running the mapper, so whatever the page draws must travel in the record itself, not only in the
 * browser-only summary cache the mapper primes.
 */
describe("mapped records carry what their pages draw (server-rendered pages)", () => {
  it("a bill's related vote carries the hour the chamber printed, and none where it printed none", () => {
    const [vote] = goldenBill.relatedVotes;
    const printed = mapBillDetail({ ...goldenBill, relatedVotes: [{ ...vote!, voteDateTimeText: " 04.05.2022 12:30 " }] });
    expect(printed.relatedVotes[0]?.summary).toMatchObject({ heldAtSourceText: "04.05.2022 12:30" });
    expect(mapBillDetail(goldenBill).relatedVotes[0]?.summary).not.toHaveProperty("heldAtSourceText");
  });

  it("a bill's related vote carries its full summary, tally included", () => {
    const detail = mapBillDetail(goldenBill);
    expect(detail.relatedVotes[0]?.summary).toMatchObject({
      voteId: "cdep:29892",
      chamber: "camera",
      tally: { pentru: 275, impotriva: 0, abtinere: 1, nuAVotat: 1 },
    });
    expect(() => ParliamentBillDetailSchema.parse(detail)).not.toThrow();
  });

  it("a vote's ballot carries its member's county", () => {
    const detail = mapVoteDetail(goldenVoteDetail);
    expect(detail.memberVotes[0]).toMatchObject({ memberId: "2:2020:12", judet: "BRAŞOV" });
  });
});

describe("mapBillDetail canonicalBillKey (gsc-duplicates-20261207)", () => {
  it("keeps the API's canonical bill for a twin view, and none for the canonical view", () => {
    expect(mapBillDetail({ ...goldenBill, canonicalBillKey: "464" }).canonicalBillId).toBe("464");
    expect(mapBillDetail({ ...goldenBill, canonicalBillKey: null }).canonicalBillId).toBeUndefined();
  });
});

describe("the law a bill became, for the link to its page", () => {
  const link = (resolutionStatus: string, actId: string | null) => ({
    relationshipKind: "becomes_law",
    resolutionStatus,
    confidenceLabel: "high",
    legalAct: actId ? { actId, title: "Legea nr. 423/2023", actType: "lege" } : null,
  });
  const actIdOf = (actLinks: ReturnType<typeof link>[]) =>
    mapBillDetail({ ...goldenBill, actLinks }).lawMilestone?.actId;

  it("counts once a link that both chambers' views of the bill return", () => {
    expect(actIdOf([link("linked", "145905"), link("linked", "145905")])).toBe("145905");
  });

  it("gives no page for a law found only in the gazette, and skips it for a linked one", () => {
    expect(actIdOf([link("linked_mo", null)])).toBeUndefined();
    expect(actIdOf([link("linked_mo", "9"), link("linked", "145905")])).toBe("145905");
    // The law itself is still named.
    expect(mapBillDetail({ ...goldenBill, actLinks: [link("linked_mo", null)] }).lawMilestone?.lawNumber).toBe("423");
  });
});

describe("a new kind of value from the API", () => {
  it("leaves a bill readable: a row of an unknown kind stays a step of the timeline", () => {
    const [first, ...others] = goldenBill.events;
    const bill = mapBillDetail({ ...goldenBill, events: [{ ...first!, rowKind: "a_later_kind" }, ...others] });
    expect(bill.timeline).toHaveLength(goldenBill.events.length);
    const step = bill.timeline.find((entry) => entry.position === first!.position)!;
    expect(step.description).toBeTruthy();
    expect(step.rowKind).toBeUndefined();
  });

  it("leaves the votes calendar readable: a gap of an unknown status is still a gap", () => {
    const coverage = {
      chamber: "senat", sourceSystem: "senat", scope: "Divizuni", sourceUrl: "https://www.senat.ro/", sourceAvailableFrom: null, observedFrom: "2001-01-01",
      observedThrough: "2026-12-28", finalizedThrough: "2026-12-16", asOf: "2026-12-28", ranges: [{ from: "2001-01-01", to: "2026-12-28" }],
      gaps: [{ date: "2026-12-07", status: "A_LATER_STATUS", reason: null }],
    };
    const activity = mapParliamentVoteActivity({ year: 2026, availableYears: [2026], days: [{ date: "2026-12-07", total: 10, camera: 0, senat: 10, comun: 0 }], coverage: [coverage] } as Parameters<typeof mapParliamentVoteActivity>[0]);
    expect(activity.days).toHaveLength(1);
    expect(activity.coverage[0]!.gaps).toEqual([{ date: "2026-12-07", status: "A_LATER_STATUS", reason: null }]);
  });
});
