import { createFileRoute } from '@tanstack/react-router';
import { NOINDEX_FOLLOW_HEAD } from '@/lib/page-head';
import { ProfilePage } from '@/features/auth/components/ProfilePage';

export const Route = createFileRoute('/settings/profile')({
  // A visitor's own page: a search engine has nothing to keep of it (GSC-001).
  head: () => NOINDEX_FOLLOW_HEAD,
  component: ProfilePage,
});
