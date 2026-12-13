import { quietImport } from '@/lib/quiet-chunk-load'

type Toast = typeof import('sonner').toast

/** Shell callers never use a toast id. Leave the synchronous API to pages that need it. */
function shellMessage(kind: 'error' | 'warning' | 'success') {
  return (...args: Parameters<Toast['error']>) => {
    void quietImport(() => import('sonner'))
      .then(({ toast }) => toast[kind](...args))
      .catch(() => undefined)
  }
}

export const toast = { error: shellMessage('error'), warning: shellMessage('warning'), success: shellMessage('success') }
