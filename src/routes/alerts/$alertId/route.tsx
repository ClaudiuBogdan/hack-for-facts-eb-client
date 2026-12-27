import { createFileRoute, Outlet } from '@tanstack/react-router';
import { NOINDEX_FOLLOW_HEAD } from '@/lib/page-head';
import { alertUrlStateSchema } from '@/schemas/alerts-search';

export const Route = createFileRoute('/alerts/$alertId')({
  validateSearch: alertUrlStateSchema,
  // A visitor's own page: a search engine has nothing to keep of it (GSC-001).
  head: () => NOINDEX_FOLLOW_HEAD,
  component: RouteComponent,
  onEnter: async ({ params, search }) => {
    if (search.alert.id !== undefined && search.alert.id !== params.alertId) {
      search.alert.id = params.alertId;
    }

    return {
      ...search,
    };
  },
});

function RouteComponent() {
  return <Outlet />;
}
