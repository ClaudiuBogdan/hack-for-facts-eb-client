import { defineConfig } from "@lingui/cli";
import { formatter } from "@lingui/format-po";
import config from "./lingui.config.ts";

const po = formatter();

// Keep translation history in the editable catalogs. Filter PO entries before
// Lingui indexes them by message ID: an obsolete entry can share an ID with a
// current one and appear later in the file.
export default defineConfig({
  ...config,
  format: {
    ...po,
    parse(content, context) {
      // The PO formatter separates entries with a blank line. Keep any
      // nonstandard group containing an active msgid, including the header.
      const entries = content.split(/\r?\n[ \t]*\r?\n/u);
      const current = entries.filter((entry) => !/^#~\s+msgid\s/mu.test(entry) || /^msgid\s/mu.test(entry));
      return po.parse(current.join("\n\n"), context);
    },
  },
});
