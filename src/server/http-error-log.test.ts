import { once } from "node:events";
import { createServer, request } from "node:http";
import { it, expect, vi } from "vitest";

import installHttpLogging, { accessRoute } from "./http-error-log";

it("emits separate, newline-terminated 5xx and access records without raw request data", async () => {
  vi.stubEnv("TRANSPARENTA_API_ACCESS_LOG", "production");
  const stdout = vi.spyOn(process.stdout, "write");
  const stderr = vi.spyOn(process.stderr, "write");
  const server = createServer((_req, reply) => {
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
