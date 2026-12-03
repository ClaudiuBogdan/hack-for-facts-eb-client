import { describe, expect, it } from "vitest";
import { limitSentryEnvelope } from "./sentry-consented-envelope";

const eventId = "aa000000000000000000000000000001";
const partyUrl = "https://transparenta.eu/procurement/suppliers/14837428?cui=14837428";

describe("consented Sentry payloads", () => {
  it("sends the written report without the location or SDK context", () => {
    const result = limitSentryEnvelope([{ event_id: eventId }, [[{ type: "feedback" }, {
      event_id: eventId,
      request: { url: partyUrl },
      contexts: { feedback: { message: "Synthetic feedback", url: partyUrl }, page: { url: partyUrl } },
      user: { id: "14837428" },
    }]]]);
    expect(result?.[1][0]?.[1]).toMatchObject({ contexts: { feedback: { message: "Synthetic feedback" } } });
    expect(JSON.stringify(result)).not.toContain("14837428");
  });

  it("keeps a deployed asset stack and strips the raw error context", () => {
    const asset = window.location.origin + "/assets/screen-aabbccdd.js";
    const result = limitSentryEnvelope([{ event_id: eventId }, [[{ type: "event" }, {
      event_id: eventId,
      exception: { values: [{ type: "TypeError", value: partyUrl, stacktrace: {
        frames: [{ filename: partyUrl }, { filename: asset, lineno: 8, colno: 1 }],
      } }] },
      breadcrumbs: [{ message: partyUrl }],
    }]]]);
    expect(result?.[1][0]?.[1]).toMatchObject({
      exception: { values: [{ type: "TypeError", stacktrace: { frames: [{ filename: asset, lineno: 8 }] } }] },
    });
    expect(JSON.stringify(result)).not.toContain("14837428");
  });

  it.each([[[]], [[{ filename: partyUrl }]]])("drops events without eligible frames (%j)", (frames) => {
    expect(limitSentryEnvelope([{ event_id: eventId }, [[{ type: "event" }, {
      event_id: eventId,
      exception: { values: [{ type: "Error", stacktrace: { frames } }] },
    }]]])).toBeNull();
  });

  it("drops all other envelope items", () => {
    expect(limitSentryEnvelope([{}, [[{ type: "attachment" }, new Uint8Array([0])]]])).toBeNull();
  });
});
