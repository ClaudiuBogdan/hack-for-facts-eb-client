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
      tags: { error_code: "browser_error" },
      user: { id: "14837428" },
    }]]]);
    expect(result?.[1][0]?.[1]).toMatchObject({ contexts: { feedback: { message: "Synthetic feedback" } } });
    expect(result?.[1][0]?.[1]).not.toHaveProperty("tags");
    expect(JSON.stringify(result)).not.toContain("14837428");
  });

  it("only sends registered templates and defined error context", () => {
    const asset = window.location.origin + "/assets/screen-aabbccdd.js";
    const route = "/procurement/suppliers/$cui";
    const limit = (tags: Record<string, unknown>) => limitSentryEnvelope([{ event_id: eventId }, [[{ type: "event" }, {
      event_id: eventId,
      exception: { values: [{ stacktrace: { frames: [{ filename: asset }] } }] },
      tags,
    }]]], new Set([route]))?.[1][0]?.[1];

    expect(limit({
      route_template: route, operation: "PnrrOverview", error_code: "graphql_http_error", arbitrary: partyUrl,
    })).toHaveProperty("tags", { route_template: route, operation: "PnrrOverview", error_code: "graphql_http_error" });
    expect(limit({
      route_template: "/procurement/suppliers/14837428", operation: "PrivateUserName", worker: partyUrl,
      error_code: "CASE_14837428",
    })).toHaveProperty("tags", { error_code: "browser_error" });
    expect(limit({
      worker: "map-analytics-group-boundary", operation: "PnrrOverview", error_code: "worker_failure",
    })).toHaveProperty("tags", { worker: "map-analytics-group-boundary", error_code: "worker_failure" });
  });

  it("keeps mapped frames and bounded diagnostics while dropping raw request data", () => {
    const filename = window.location.origin + "/assets/charts-12345678.js";
    const event = {
      event_id: eventId,
      exception: { values: [{ type: "Error", value: partyUrl, stacktrace: { frames: [
        { filename, in_app: false }, { filename, in_app: true, lineno: 12, colno: 7, vars: { partyUrl } },
      ] } }] },
      tags: { error_code: "graphql_http_error", operation: "Datasets", http_status: 502 },
      breadcrumbs: [
        { category: "fetch", timestamp: 1, data: { url: partyUrl, method: "POST", status_code: 502 } },
        { category: "navigation", timestamp: 2, data: { to: partyUrl } },
        { category: "ui.click", timestamp: 3, message: partyUrl },
        { category: "console", timestamp: 4, message: partyUrl },
      ],
      contexts: { browser: { name: partyUrl } }, request: { headers: { authorization: partyUrl } },
    };
    const send = () => limitSentryEnvelope([{ event_id: eventId }, [[{ type: "event" }, event]]])?.[1][0]?.[1];
    const sent = send();
    expect(sent).toMatchObject({
      exception: { values: [{ value: "GraphQL HTTP error · 502 · Datasets", stacktrace: { frames: [
        { in_app: false }, { in_app: true, lineno: 12, colno: 7 },
      ] } }] },
      tags: { http_status: 502 },
    });
    expect(sent).toHaveProperty("breadcrumbs", [
      { category: "fetch", timestamp: 1, data: { method: "POST", status_code: 502 } },
      { category: "navigation", timestamp: 2 }, { category: "ui.click", timestamp: 3 },
    ]);
    expect(JSON.stringify(sent)).not.toContain("14837428");
    event.tags.http_status = 14837428;
    expect(send()).not.toHaveProperty("tags.http_status");
  });

  it("describes common JavaScript failures without copying their dynamic text", () => {
    const filename = window.location.origin + "/assets/entry-12345678.js";
    const result = limitSentryEnvelope([{ event_id: eventId }, [[{ type: "event" }, {
      event_id: eventId,
      exception: { values: [{ type: "TypeError", value: "Cannot read properties of null (reading 14837428)",
        stacktrace: { frames: [{ filename }] } }] },
    }]]]);
    expect(result?.[1][0]?.[1]).toHaveProperty("exception.values.0.value", "Cannot read a property of null");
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
