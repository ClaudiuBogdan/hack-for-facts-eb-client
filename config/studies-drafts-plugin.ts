import path from "path";
import type { Plugin } from "vite";
import { STUDY_INDEX } from "../src/features/studies/registry/study-index";

const CONTENT_DIRECTORY = "src/features/studies/content";
const DRAFT_STUB_ID = "\0studies-draft-stub";
const DRAFT_STUB = "export {};\n";

/** A module id as a plain forward-slash file path: no `\0` prefix, no `?query` or `#hash`. */
function filePathOf(id: string): string {
  return id.replace(/^\0/, "").split(/[?#]/)[0]?.replace(/\\/g, "/") ?? "";
}

/**
 * Keeps a draft study's code out of a production build (docs/studies/README.md, "Drafts are not in the public
 * assets"). `study-catalog.ts` already gates each study's `import()` on its status, and the minifier drops a draft's
 * branch, but the bundler still emits the chunks it discovered: unreferenced, yet served from `.output/public`.
 *
 * Three layers, each cheap:
 * - `resolveId` sends any import that lands under a draft's `content/<slug>/` to one empty module. It resolves only
 *   imports that can reach study content (the specifier names `studies/content`, or the importer is a studies module),
 *   so the rest of the app pays nothing; an import from any other feature still matches by its specifier.
 * - `load` empties any draft module that reached the graph another way (an alias, a re-export).
 * - `generateBundle` fails the build if an emitted asset (`new URL(…, import.meta.url)`, `?url`) came from a draft
 *   folder: those bytes are copied without passing through `load`.
 *
 * Mirrors `import.meta.env.DEV`: only a production build leaves drafts out; `yarn dev` and a development-mode build
 * keep them. The status read is `STUDY_INDEX`, the same switch the routes use. Register it for workers too
 * (`worker.plugins`): they are bundled without the top-level plugins.
 */
export function createStudiesDraftsPlugin(): Plugin {
  let draftDirectories: readonly string[] = [];
  let root = "";
  const isDraftFile = (id: string) => {
    const file = filePathOf(id);
    return draftDirectories.some((directory) => file.startsWith(directory));
  };
  return {
    name: "studies-drafts-out-of-build",
    enforce: "pre",
    configResolved(config) {
      root = config.root.replace(/\\/g, "/").replace(/\/$/, "");
      draftDirectories =
        config.command === "build" && config.isProduction
          ? STUDY_INDEX.filter((entry) => entry.status === "draft").map((entry) => `${root}/${path.posix.join(CONTENT_DIRECTORY, entry.slug)}/`)
          : [];
    },
    async resolveId(source, importer, options) {
      if (draftDirectories.length === 0 || source === DRAFT_STUB_ID) return null;
      const mayReachContent = source.replace(/\\/g, "/").includes("studies/content") || (importer !== undefined && filePathOf(importer).includes("/src/features/studies/"));
      if (!mayReachContent) return null;
      const resolved = await this.resolve(source, importer, { ...options, skipSelf: true });
      return resolved && isDraftFile(resolved.id) ? DRAFT_STUB_ID : null;
    },
    load(id) {
      if (id === DRAFT_STUB_ID) return DRAFT_STUB;
      return draftDirectories.length > 0 && isDraftFile(id) ? DRAFT_STUB : null;
    },
    generateBundle(_options, bundle) {
      if (draftDirectories.length === 0) return;
      for (const output of Object.values(bundle)) {
        if (output.type !== "asset") continue;
        const source = output.originalFileNames.find((name) => isDraftFile(path.isAbsolute(name) ? name : path.posix.join(root, name.replace(/\\/g, "/"))));
        if (source) this.error(`A draft study's file would be published as ${output.fileName} (from ${source}). Publish the study or remove the reference.`);
      }
    },
  };
}
