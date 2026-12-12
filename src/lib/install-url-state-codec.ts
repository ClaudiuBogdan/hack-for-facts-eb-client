import { installUrlStateCodec } from './compressed-search'
import * as codec from './url-state-codec'

// Installed at server startup, before a chart URL is parsed, or with a lazy chart writer.
// Once installed it stays available to the synchronous router, including back/forward reads.
installUrlStateCodec(codec)
