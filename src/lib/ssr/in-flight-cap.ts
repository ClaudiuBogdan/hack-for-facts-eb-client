/**
 * A bound on how many of one kind of slow read a server process runs at once. Past the bound a read is not started:
 * it fails at once with `InFlightBusyError`, and the caller treats it as any failed read (the browser reads it instead).
 *
 * The bound is per process, so a total across pods is the bound times the pods. Production's client scales to eight
 * pods (`k8s/base/hpa.yaml`), Chronos dev runs two fixed ones: `perPodInFlight` gives one in production and two
 * elsewhere (PROC-004, PROC-005).
 */

export class InFlightBusyError extends Error {
  constructor(readonly what: string) {
    super(`${what}: too many reads in flight`)
    this.name = 'InFlightBusyError'
  }
}

/** Reads of one slow kind a pod may run at once, by the deployment's `VITE_APP_ENVIRONMENT`. */
export function perPodInFlight(environment: string): number {
  return environment === 'production' ? 1 : 2
}

export function createInFlightCap(what: string, limit: number): <T>(start: () => Promise<T>) => Promise<T> {
  let running = 0
  return async <T>(start: () => Promise<T>): Promise<T> => {
    if (running >= limit) throw new InFlightBusyError(what)
    running += 1
    try {
      return await start()
    } finally {
      running -= 1
    }
  }
}
