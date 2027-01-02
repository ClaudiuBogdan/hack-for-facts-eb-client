export type EurostatErrorKind =
  'preparing' | 'rate-limited' | 'too-large' | 'unavailable' | 'timeout' | 'network' | 'invalid' | 'empty'

/** `message` is diagnostic; callers translate `kind` for readers. */
export class EurostatError extends Error {
  readonly kind: EurostatErrorKind

  constructor(kind: EurostatErrorKind, message: string, options?: ErrorOptions) {
    super(message, options)
    this.name = 'EurostatError'
    this.kind = kind
  }
}
