import { describe, expect, it } from 'vitest'
import { chunkedReaderKey } from './chunked-reader-key'

const TOKEN_V1 = 'gen1:f274736:645574:unit-compiler-v1'
const TOKEN_V2 = 'gen1:f274736:645574:unit-compiler-v2'

function tldf({ runId, token }: { readonly runId: number; readonly token: string }) {
  return { generation: { run_id: runId }, text_sha256: token }
}

describe('chunkedReaderKey', () => {
  it('changes when the text token changes within the same document and run', () => {
    const before = chunkedReaderKey({ documentId: 'f274736', tldf: tldf({ runId: 645574, token: TOKEN_V1 }) })
    const after = chunkedReaderKey({ documentId: 'f274736', tldf: tldf({ runId: 645574, token: TOKEN_V2 }) })
    expect(after).not.toBe(before)
  })

  it('is the same for the same document, run and token', () => {
    const first = chunkedReaderKey({ documentId: 'f274736', tldf: tldf({ runId: 645574, token: TOKEN_V2 }) })
    const second = chunkedReaderKey({ documentId: 'f274736', tldf: tldf({ runId: 645574, token: TOKEN_V2 }) })
    expect(second).toBe(first)
  })

  it('changes when the run changes under the same token', () => {
    const before = chunkedReaderKey({ documentId: 'f274736', tldf: tldf({ runId: 645574, token: TOKEN_V2 }) })
    const after = chunkedReaderKey({ documentId: 'f274736', tldf: tldf({ runId: 645575, token: TOKEN_V2 }) })
    expect(after).not.toBe(before)
  })

  it('changes when the document changes under the same run and token', () => {
    const one = chunkedReaderKey({ documentId: 'f274736', tldf: tldf({ runId: 645574, token: TOKEN_V2 }) })
    const other = chunkedReaderKey({ documentId: 'f274737', tldf: tldf({ runId: 645574, token: TOKEN_V2 }) })
    expect(other).not.toBe(one)
  })

  it('still yields a key without a document id, distinct from a real document', () => {
    const real = chunkedReaderKey({ documentId: 'f274736', tldf: tldf({ runId: 645574, token: TOKEN_V2 }) })
    const fromNull = chunkedReaderKey({ documentId: null, tldf: tldf({ runId: 645574, token: TOKEN_V2 }) })
    const fromUndefined = chunkedReaderKey({ documentId: undefined, tldf: tldf({ runId: 645574, token: TOKEN_V2 }) })
    expect(fromNull).toEqual(expect.any(String))
    expect(fromNull.length).toBeGreaterThan(0)
    expect(fromUndefined).toBe(fromNull)
    expect(fromNull).not.toBe(real)
  })
})
