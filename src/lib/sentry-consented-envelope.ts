import type { BaseEnvelopeHeaders, EventEnvelope, StackFrame } from "@sentry/core";
import { env } from "@/config/env";
import { describeSentryError, limitSentryErrorTags } from "@/lib/sentry-error-context";

function object(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null ? value as Record<string, unknown> : {};
}

function assetFrame(value: unknown): StackFrame | undefined {
  const { filename, lineno, colno, in_app } = object(value);
  if (typeof filename !== "string") return;
  const prefix = window.location.origin + "/assets/";
  if (!filename.startsWith(prefix) || !/^[\w.-]+-[\w-]{8,}\.js$/.test(filename.slice(prefix.length))) return;
  return {
    filename,
    in_app: in_app !== false,
    lineno: typeof lineno === "number" ? lineno : undefined,
    colno: typeof colno === "number" ? colno : undefined,
  };
}

// Keep only the browser family and major version. Never copy the user agent.
function browserContext() {
  const agent = navigator.userAgent;
  for (const [name, pattern] of [
    ["Edge", /Edg(?:A|iOS)?\/(\d{1,3})\b/],
    ["Firefox", /(?:Firefox|FxiOS)\/(\d{1,3})\b/],
    ["Opera", /OPR\/(\d{1,3})\b/],
    ["Chrome", /(?:Chrome|CriOS)\/(\d{1,3})\b/],
    ["Safari", /Version\/(\d{1,3})\b.*Safari\//],
  ] as const) {
    const match = pattern.exec(agent);
    if (match) return { name, version: match[1] };
  }
  return undefined;
}

// Scope breadcrumbs can arrive after beforeBreadcrumb. Build fresh records at
// the transport so URLs, selectors, console arguments and headers stay local.
function safeBreadcrumbs(input: unknown) {
  if (!Array.isArray(input)) return [];
  return input.slice(-30).flatMap((item: unknown) => {
    const { category, timestamp, data } = object(item);
    if (typeof timestamp !== "number" || !Number.isFinite(timestamp)) return [];
    if (category === "navigation" || category === "ui.click") return [{ category, timestamp }];
    if (category !== "fetch" && category !== "xhr") return [];
    const { method, status_code } = object(data);
    if (typeof method !== "string" || !/^(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)$/.test(method)) return [];
    const status = typeof status_code === "number" && Number.isInteger(status_code) &&
      status_code >= 100 && status_code <= 599 ? status_code : undefined;
    return [{ category, timestamp, data: { method, status_code: status } }];
  });
}

/** Send the written report, or a deployed-script stack with allowlisted tags. */
export function limitSentryEnvelope(
  [header, items]: readonly [BaseEnvelopeHeaders, readonly (readonly [{ type: string }, unknown])[]],
  routeTemplates?: ReadonlySet<string>,
): EventEnvelope | null {
  const limited: EventEnvelope[1] = [];
  for (const [item, payload] of items) {
    const event = object(payload);
    if (typeof event.event_id !== "string" || !/^[a-f0-9]{32}$/.test(event.event_id)) continue;
    const metadata = {
      event_id: event.event_id,
      timestamp: typeof event.timestamp === "number" ? event.timestamp : undefined,
      platform: "javascript",
      release: env.VITE_APP_VERSION,
      environment: env.VITE_APP_ENVIRONMENT,
    };
    if (item.type === "feedback") {
      const feedback = object(object(event.contexts).feedback);
      if (typeof feedback.message !== "string" || !feedback.message.trim()) continue;
      limited.push([{ type: "feedback" }, {
        ...metadata,
        type: "feedback",
        level: "info",
        contexts: { feedback: {
          message: feedback.message,
          name: typeof feedback.name === "string" ? feedback.name : undefined,
          contact_email: typeof feedback.contact_email === "string" ? feedback.contact_email : undefined,
          source: "widget",
        } },
      }]);
    } else if (item.type === "event") {
      const values = object(event.exception).values;
      const errors = Array.isArray(values) ? values : [];
      const stack = errors.flatMap((error: unknown) => {
        const frames = object(object(error).stacktrace).frames;
        return Array.isArray(frames) ? frames.map(assetFrame).filter((frame) => frame !== undefined) : [];
      });
      // This transport only sends deployed-script stacks. An empty stack has no
      // source location and Sentry rejects it as invalid; don't send that item.
      if (stack.length === 0) continue;
      const { type, value } = object(errors[errors.length - 1]);
      const errorType = typeof type === "string" &&
        /^(Error|TypeError|RangeError|SyntaxError|ReferenceError|URIError|AggregateError|EvalError)$/.test(type)
        ? type : "Error";
      const debugImages = object(event.debug_meta).images;
      const images = Array.isArray(debugImages) ? debugImages.flatMap((image: unknown) => {
        const { type, code_file, debug_id } = object(image);
        if (type !== "sourcemap" || typeof code_file !== "string" ||
            !stack.some((frame) => frame.filename === code_file) ||
            typeof debug_id !== "string" || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(debug_id)) return [];
        return [{ type: "sourcemap" as const, code_file, debug_id }];
      }) : [];
      const tags = limitSentryErrorTags(object(event.tags), routeTemplates);
      const browser = browserContext();
      limited.push([{ type: "event" }, {
        ...metadata,
        level: "error",
        tags,
        contexts: browser ? { browser } : undefined,
        breadcrumbs: safeBreadcrumbs(event.breadcrumbs),
        debug_meta: { images },
        exception: { values: [{ type: errorType, value: describeSentryError(tags, value), stacktrace: { frames: stack } }] },
      }]);
    }
  }
  const eventId = header.event_id;
  return limited.length && typeof eventId === "string" && /^[a-f0-9]{32}$/.test(eventId)
    ? [{ event_id: eventId, sent_at: new Date().toISOString() }, limited]
    : null;
}
