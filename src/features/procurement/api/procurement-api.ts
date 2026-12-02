/** Live-only procurement facade. There is intentionally no fixture fallback. */
export type { ProcurementSliceScope } from './procurement-api.live'
export {
  fetchProcurementSearchLive as fetchProcurementSearch,
  fetchSupplierDirectAnalyticsLive as fetchProcurementSupplierDirectAnalytics,
  fetchSupplierRecordsLive as fetchProcurementSupplierRecords,
} from './procurement-api.live'
