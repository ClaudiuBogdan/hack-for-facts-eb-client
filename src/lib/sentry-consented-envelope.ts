import type { BaseEnvelopeHeaders, EventEnvelope, StackFrame } from "@sentry/core";
import { env } from "@/config/env";
import { limitSentryErrorTags } from "@/lib/sentry-error-context";

function object(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null ? value as Record<string, unknown> : {};
}

function assetFrame(value: unknown): StackFrame | undefined {
  const { filename, lineno, colno } = object(value);
  if (typeof filename !== "string") return;
  const prefix = window.location.origin + "/assets/";
  if (!filename.startsWith(prefix) || !/^[\w.-]+-[\w-]{8,}\.js$/.test(filename.slice(prefix.length))) return;
  return { filename, lineno: typeof lineno === "number" ? lineno : undefined, colno: typeof colno === "number" ? colno : undefined };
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
      const type = object(errors[errors.length - 1]).type;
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
      limited.push([{ type: "event" }, {
        ...metadata,
        level: "error",
        tags: limitSentryErrorTags(object(event.tags), routeTemplates),
        debug_meta: { images },
        exception: { values: [{ type: errorType, value: "Browser error", stacktrace: { frames: stack } }] },
      }]);
    }
  }
  const eventId = header.event_id;
  return limited.length && typeof eventId === "string" && /^[a-f0-9]{32}$/.test(eventId)
    ? [{ event_id: eventId, sent_at: new Date().toISOString() }, limited]
    : null;
}
