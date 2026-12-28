import type { Plugin } from "vite";
import { collectScriptChain, EMPTY_SCRIPT_CHAIN, scriptChainProblem, type ScriptChain } from "../src/components/app/script-chain";

const MODULE_ID = "virtual:script-chain";
const RESOLVED_ID = `\0${MODULE_ID}`;

/**
 * Hands the client build's script chain to the server build as `virtual:script-chain` (see
 * `src/components/app/script-chain.ts`), the way TanStack Start hands it its manifest: the client environment
 * builds first, this records its chunks at `generateBundle`, and the server environment's build reads them. Every
 * other load (the client's own, `yarn dev`, tests) gets an empty chain, so nothing is preloaded there.
 *
 * A server build whose chain is incomplete fails (`scriptChainProblem`).
 *
 * It also keeps those chunks out of the preload lists Vite writes beside every dynamic import. The bundle has one
 * entry, and a browser runs none of its code before the entry and all it imports statically have loaded: naming them
 * again preloads nothing, and the entry alone named them 11,000 times. `scripts/validate-build-output.mjs` fails when
 * they are back.
 */
export function createScriptChainPlugin(): Plugin {
  let chain: ScriptChain = EMPTY_SCRIPT_CHAIN;
  let base = "/";
  let loadedWithEntry: ReadonlySet<string> = new Set();
  return {
    name: "script-chain",
    sharedDuringBuild: true,
    config: () => ({
      environments: {
        client: { build: { modulePreload: { resolveDependencies: (_file, files) => files.filter((file) => !loadedWithEntry.has(file)) } } },
      },
    }),
    configResolved(config) {
      base = config.base;
    },
    resolveId(id) {
      return id === MODULE_ID ? RESOLVED_ID : null;
    },
    load(id) {
      if (id !== RESOLVED_ID) return null;
      const serverBuild = this.environment?.name === "ssr" && this.environment.config.command === "build";
      const problem = serverBuild ? scriptChainProblem(chain) : null;
      if (problem) this.error(`script-chain: ${problem}.`);
      return `export default ${JSON.stringify(serverBuild ? chain : EMPTY_SCRIPT_CHAIN)};`;
    },
    generateBundle(_options, bundle) {
      if (this.environment?.name !== "client") return;
      const chunks = Object.values(bundle).flatMap((output) =>
        output.type === "chunk"
          ? [{ fileName: output.fileName, isEntry: output.isEntry, imports: output.imports, facadeModuleId: output.facadeModuleId }]
          : [],
      );
      chain = collectScriptChain({ chunks, base });
      const entries = chunks.filter((chunk) => chunk.isEntry);
      loadedWithEntry = new Set(entries.length === 1 ? [entries[0].fileName, ...chain.entryGraph.map((address) => address.slice(base.length))] : []);
    },
  };
}
