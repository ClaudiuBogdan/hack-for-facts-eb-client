import { NodeRequest } from "srvx/node";
import { withVisitorScope } from "./visitor-scope";
import { withSsrVisitor } from "@/lib/api/ssr-visitor";
import { once } from "node:events";
import { createServer, request } from "node:http";
import { it, expect, vi } from "vitest";

import installHttpLogging, { accessRoute } from "./http-error-log";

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
      installHttpLogging({} as Parameters<typeof installHttpLogging>[0]),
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

it("labels the sitemap index and its child files as guides in the access log", () => {
  expect(accessRoute("/sitemap.xml")).toBe("web.guide");
  expect(accessRoute("/sitemap-entities-1.xml")).toBe("web.guide");
  expect(accessRoute("/sitemapx")).toBe("web.other");
});
