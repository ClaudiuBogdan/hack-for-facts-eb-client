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
 */
export function createScriptChainPlugin(): Plugin {
  let chain: ScriptChain = EMPTY_SCRIPT_CHAIN;
  let base = "/";
  return {
    name: "script-chain",
    sharedDuringBuild: true,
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
    },
  };
}
