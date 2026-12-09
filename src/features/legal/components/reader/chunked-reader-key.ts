import type { TldfGeneration, TldfManifestPayload } from '../../lib/tldf/types'

/**
 * The React key of the chunked act-text reader. Its chunk slots belong to
 * one document's text as one manifest describes it, so the key names the
 * document, the generation's run AND the manifest's text token: a manifest
 * refetched under the same run but with a different `text_sha256` must
 * remount the reader with fresh slots, not keep groups loaded against the
 * old text (the chunk generation pin would refuse them). The token is opaque
 * (`gen1:<documentId>:<runId>:<compilerVersion>` today) and is used exactly
 * as served, never parsed.
 */
export function chunkedReaderKey({
  documentId,
  tldf,
}: {
  readonly documentId: string | null | undefined
  readonly tldf: Pick<TldfManifestPayload, 'text_sha256'> & {
    readonly generation: Pick<TldfGeneration, 'run_id'>
  }
}): string {
  return `${documentId ?? ''}:${tldf.generation.run_id}:${tldf.text_sha256}`
}
