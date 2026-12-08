import { createFileRoute } from '@tanstack/react-router';
import { NOINDEX_FOLLOW_HEAD } from '@/lib/page-head';

export const Route = createFileRoute('/maps/datasets/$datasetId')({
  // A reader's own tool, drawn in the browser: never a page of the index (GSC-001).
  head: () => NOINDEX_FOLLOW_HEAD,
  ssr: false,
});
