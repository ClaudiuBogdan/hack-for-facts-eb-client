import { webRequestId } from "./ssr-request-id";
import { subscribe } from "node:diagnostics_channel";
import { IncomingMessage, ServerResponse } from "node:http";
import { definePlugin } from "nitro";

const hosts = new Set(["transparenta.eu", "prod-chronos.transparenta.eu"]);
const methods = new Set([
  "GET",
  "HEAD",
  "POST",
  "PUT",
  "DELETE",
  "OPTIONS",
  "PATCH",
]);
const guides = new Set([
  "/robots.txt",
  "/sitemap.xml",
  "/llms.txt",
  "/api-guide.md",
]);

export function accessRoute(url: string | undefined): string | undefined {
  const path = url?.split("?", 1)[0] ?? "";
  if (
    path === "" ||
    path === "/readyz" ||
    path === "/healthz" ||
    path.startsWith("/assets/")
  )
    return;
  if (guides.has(path) || path.startsWith("/ai/") || path.startsWith("/sitemap-"))
    return "web.guide";
  if (path === "/") return "web.home";
  if (path.startsWith("/entities/")) return "web.entity";
  return "web.other";
}

function serverResponse(message: unknown): ServerResponse | undefined {
  if (
    message !== null &&
    typeof message === "object" &&
    "response" in message
  ) {
    return message.response instanceof ServerResponse
      ? message.response
      : undefined;
  }
}

/**
 * A share picture answered „too busy" on purpose: the only 503 of these addresses (share-images/service.ts; a fault there
 * is a 500). A crawler's burst makes hundreds of them; they are counted in one line of their own, so that a real fault
 * stays visible among the 5xx lines. Told by address and status: Node keeps no headers passed to `writeHead`.
 */
function isBusySharePicture(url: string | undefined, response: ServerResponse): boolean {
  return (
    response.statusCode === 503 &&
    /\/share-image(?:\.png)?$/u.test(url?.split("?", 1)[0] ?? "")
  );
}

/** Counts, and writes the count at most once in `everyMs`; nothing while there is nothing to count. */
function busyCounter(everyMs: number) {
  let count = 0;
  return () => {
    count += 1;
    if (count > 1) return;
    setTimeout(() => {
      process.stderr.write(
        `{"event":"transparenta.share.busy","count":${count}}\n`,
      );
      count = 0;
    }, everyMs).unref();
  };
}

const install = (_nitro?: unknown, { busyEveryMs = 10_000 } = {}) => {
  const countBusy = busyCounter(busyEveryMs);
  const accessEnabled =
    process.env.TRANSPARENTA_API_ACCESS_LOG === "production";
  const starts = new WeakMap<ServerResponse, number>();
  let sampled = 0;
  if (accessEnabled) {
    subscribe("http.server.request.start", (message) => {
      const response = serverResponse(message);
      if (response !== undefined) starts.set(response, performance.now());
    });
  }
  // Nitro can return a 200 before the Node adapter detects a failed body stream.
  subscribe("http.server.response.finish", (message) => {
    const response = serverResponse(message);
    if (response === undefined) return;
    const url =
      message !== null &&
      typeof message === "object" &&
      "request" in message &&
      message.request instanceof IncomingMessage
        ? message.request.url
        : undefined;
    if (isBusySharePicture(url, response)) countBusy();
    else if (response.statusCode >= 500 && response.statusCode <= 599) {
      process.stderr.write('{"event":"transparenta.http.5xx"}\n');
    }
    const started = starts.get(response);
    if (
      started === undefined ||
      message === null ||
      typeof message !== "object" ||
      !("request" in message) ||
      !(message.request instanceof IncomingMessage)
    )
      return;
    const request = message.request;
    const route = accessRoute(request.url);
    if (route === undefined) return;
    // Keep web errors and one in ten other completed origin responses per worker.
    if (response.statusCode < 400 && sampled++ % 10 !== 0) return;
    const host = request.headers.host?.split(":", 1)[0]?.toLowerCase() ?? "";
    const method = request.method ?? "";
    process.stdout.write(
      JSON.stringify({
        event: "transparenta.http.access",
        access: {
          "request.id": webRequestId(request),
          "access.source": "web",
          "server.address": hosts.has(host) ? host : "other",
          "http.request.method": methods.has(method) ? method : "_OTHER",
          "http.route": route,
          "http.response.status_code": response.statusCode,
          "http.server.duration_ms": Math.min(
            Math.round(performance.now() - started),
            1_200_000,
          ),
          "http.transport.outcome": "completed",
        },
      }) + "\n",
    );
  });
};

export default definePlugin((nitro) => install(nitro));
export { install as installHttpLogging };
