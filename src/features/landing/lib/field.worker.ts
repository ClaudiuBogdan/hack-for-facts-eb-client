import { startFieldWorker, type FieldWorkerScope } from '@/features/landing/lib/field-worker-host'

/** The margin field's worker. Everything it does is in `field-worker-host.ts`. */
startFieldWorker(self as unknown as FieldWorkerScope)
