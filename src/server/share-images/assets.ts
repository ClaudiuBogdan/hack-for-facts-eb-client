import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'

export async function readPublicAsset(name: string): Promise<Buffer<ArrayBufferLike>> {
  // Docker copies .output into /app. Source checkouts keep the same files in public.
  try {
    return await readFile(resolve('.output/public', name))
  } catch {
    return readFile(resolve('public', name))
  }
}
