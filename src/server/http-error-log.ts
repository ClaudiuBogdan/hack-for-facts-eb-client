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

export default definePlugin(() => {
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
    if (response.statusCode >= 500 && response.statusCode <= 599) {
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
});
