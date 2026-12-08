import { createFileRoute } from '@tanstack/react-router';
import { NOINDEX_FOLLOW_HEAD } from '@/lib/page-head';
import { z } from 'zod';

const NewMapSearchSchema = z.object({
  cloneRef: z.string().optional(),
  state: z.unknown().optional(),
});

export const Route = createFileRoute('/maps/editor/new')({
  // A reader's own tool, drawn in the browser: never a page of the index (GSC-001).
  head: () => NOINDEX_FOLLOW_HEAD,
  ssr: false,
  validateSearch: NewMapSearchSchema,
});
