import { createLazyFileRoute, useNavigate } from '@tanstack/react-router';
import { useEffect } from 'react';
import { t } from '@lingui/core/macro';
import { SeriesPage } from '@/features/advanced-map-datasets/components/series-page';
import { useSeriesRouteSearch } from '@/features/advanced-map-datasets/hooks/use-series-route-search';
import { DotLoader } from '@/features/maps-hub/components/maps-parts';

export const Route = createLazyFileRoute('/maps/datasets/new')({
  component: NewDatasetRouteComponent,
});

function NewDatasetRouteComponent() {
  const navigate = useNavigate({ from: '/maps/datasets/new' });
  const search = Route.useSearch();
  const draftId = search.draftId ?? '';
  const { onSearch, viewport } = useSeriesRouteSearch(search);

  // A new series without its id (the hub's „Serie nouă” link): one is made, and the address keeps it.
  useEffect(() => {
    if (draftId !== '') return;
    void navigate({ search: (previousSearch) => ({ ...previousSearch, draftId: crypto.randomUUID() }), replace: true });
  }, [draftId, navigate]);

  if (draftId === '') {
    return <DotLoader label={t`Loading the series`} className="py-24" />;
  }

  return <SeriesPage key={draftId} mode="new" resource={`draft:${draftId}`} search={search} onSearch={onSearch} viewport={viewport} />;
}
