import { createFileRoute, Outlet } from '@tanstack/react-router';
import { NOINDEX_FOLLOW_HEAD } from '@/lib/page-head';
import { newAlertSearchSchema } from '@/schemas/alerts-search';

export const Route = createFileRoute('/alerts/new')({
  validateSearch: newAlertSearchSchema,
  // A visitor's own page: a search engine has nothing to keep of it (GSC-001).
  head: () => NOINDEX_FOLLOW_HEAD,
  component: Outlet,
});
