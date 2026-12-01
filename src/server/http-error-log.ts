import { subscribe } from "node:diagnostics_channel";
import { ServerResponse } from "node:http";
import { definePlugin } from "nitro";

export default definePlugin(() => {
  // Nitro can return a 200 before the Node adapter detects a failed body stream.
  subscribe("http.server.response.finish", (message) => {
    if (
      message !== null &&
      typeof message === "object" &&
      "response" in message &&
      message.response instanceof ServerResponse &&
      message.response.statusCode >= 500 &&
      message.response.statusCode <= 599
    ) {
      process.stderr.write('{"event":"transparenta.http.5xx"}\n');
    }
  });
});
