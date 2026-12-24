import { NodeRequest } from "srvx/node";
import { withVisitorScope } from "./visitor-scope";
import { withSsrVisitor } from "@/lib/api/ssr-visitor";
import { once } from "node:events";
import { createServer, request } from "node:http";
import { it, expect, vi } from "vitest";

import plugin, { accessRoute, installHttpLogging } from "./http-error-log";

it("emits separate, newline-terminated 5xx and access records without raw request data", async () => {
  vi.stubEnv("TRANSPARENTA_API_ACCESS_LOG", "production");
  const stdout = vi.spyOn(process.stdout, "write");
  const stderr = vi.spyOn(process.stderr, "write");
  let parent: string | null = null;
  const server = createServer((req, reply) => {
    const incoming = new NodeRequest({ req, res: reply });
    withVisitorScope(incoming, () => {
      const init = withSsrVisitor("http://hack-for-facts-eb-server.transparenta-eu-prod.svc.cluster.local/api/v1/graphql", { method: "POST" });
      parent = new Headers(init.headers).get("x-transparenta-ssr-id");
    });
    reply.writeHead(500);
    reply.end("server response");
  });
  const ready = once(server, "listening");
  server.listen(0, "127.0.0.1");
  try {
    await Promise.resolve(
      plugin({} as Parameters<typeof plugin>[0]),
    );
    await ready;
    const address = server.address();
    if (address === null || typeof address === "string")
      throw new Error("Missing HTTP address");
    await new Promise<void>((resolve, reject) => {
      const probe = request(
        {
          hostname: "127.0.0.1",
          port: address.port,
          path: "/entities/private-path-sentinel?key=private-query-sentinel",
          headers: {
            Host: "transparenta.eu",
            "x-transparenta-ssr-id": "09a1e913-f41b-4adc-a183-cf500cbc82fe",
            "CF-Connecting-IP": "198.51.100.55",
          },
        },
        (response) => {
          response.resume();
          response.on("end", resolve);
          response.on("error", reject);
        },
      );
      probe.on("error", reject);
      probe.end();
    });
    const output = stdout.mock.calls
      .map(([chunk]) => String(chunk))
      .find((line) => line.includes('"event":"transparenta.http.access"'));
    const error = stderr.mock.calls
      .map(([chunk]) => String(chunk))
      .find((line) => line.includes('"event":"transparenta.http.5xx"'));
    expect(error).toBe('{"event":"transparenta.http.5xx"}\n');
    expect(parent).toMatch(/^[a-f0-9-]{36}$/u);
    expect(parent).not.toBe("09a1e913-f41b-4adc-a183-cf500cbc82fe");
    expect(output).toContain(`"request.id":"${parent}"`);
    expect(output).toMatch(/\n$/u);
    expect(output).toContain('"http.route":"web.entity"');
    expect(output).toContain('"http.response.status_code":500');
    expect(output).toContain('"server.address":"transparenta.eu"');
    expect(output).not.toContain("private-path-sentinel");
    expect(output).not.toContain("private-query-sentinel");
    expect(output).not.toContain("198.51.100.55");
  } finally {
    server.closeAllConnections();
    server.close();
    stdout.mockRestore();
    stderr.mockRestore();
    vi.unstubAllEnvs();
  }
});

it("counts the share pictures that are too busy in one line of their own, and keeps every real fault a 5xx line", async () => {
  // The clock is the test's: the count closes when the test says so, however slow the requests are.
  vi.useFakeTimers({ toFake: ["setTimeout"] });
  const stderr = vi.spyOn(process.stderr, "write").mockReturnValue(true);
  const answers: Record<string, [status: number, headers: Record<string, string>]> = {
    "/companies/1/share-image.png?iv=2": [503, { "retry-after": "10" }],
    "/maps/public/private-sentinel/share-image": [503, { "retry-after": "10" }],
    // The fallback picture itself cannot be read; a page past its deadline; a page whose address only looks alike: 5xx, all three.
    "/companies/2/share-image.png": [500, {}],
    "/companies/3": [503, { "retry-after": "5" }],
    "/companies/share-image.png/4": [503, { "retry-after": "10" }],
  };
  const server = createServer((incoming, reply) => {
    const [status, headers] = answers[incoming.url ?? ""]!;
    reply.writeHead(status, headers);
    reply.end("x");
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  try {
    installHttpLogging(undefined, { busyEveryMs: 60 });
    stderr.mockClear();
    const { port } = server.address() as { port: number };
    const linesOf = (event: string) => stderr.mock.calls.map(([chunk]) => String(chunk)).filter((line) => line.includes(event));
    const own = () => linesOf("transparenta.share.busy");
    const before = linesOf("transparenta.http.5xx").length;
    for (const path of [...Object.keys(answers), "/companies/1/share-image.png?iv=2"]) await (await fetch(`http://127.0.0.1:${port}${path}`)).text();
    expect(own()).toEqual([]);
    vi.advanceTimersByTime(60);
    // This file installs the plugin more than once, and each one writes its 5xx lines: three faults each.
    const written = linesOf("transparenta.http.5xx").length - before;
    expect(written % 3).toBe(0);
    expect(own()).toEqual(['{"event":"transparenta.share.busy","count":3}\n']);
    expect(stderr.mock.calls.map(([chunk]) => String(chunk)).join("")).not.toMatch(/sentinel|companies/u);
    // Quiet again: no line without a busy answer.
    stderr.mockClear();
    vi.advanceTimersByTime(600);
    expect(own()).toEqual([]);
  } finally {
    server.closeAllConnections();
    server.close();
    vi.useRealTimers();
    stderr.mockRestore();
  }
});

it("labels the sitemap index and its child files as guides in the access log", () => {
  expect(accessRoute("/sitemap.xml")).toBe("web.guide");
  expect(accessRoute("/sitemap-entities-1.xml")).toBe("web.guide");
  expect(accessRoute("/sitemapx")).toBe("web.other");
});
