import { createLazyFileRoute } from '@tanstack/react-router';
import { SeriesPage } from '@/features/advanced-map-datasets/components/series-page';
import { useSeriesRouteSearch } from '@/features/advanced-map-datasets/hooks/use-series-route-search';

export const Route = createLazyFileRoute('/maps/datasets/$datasetId')({
  component: DatasetDetailRouteComponent,
});

function DatasetDetailRouteComponent() {
  const { datasetId } = Route.useParams();
  const search = Route.useSearch();
  const { onSearch, viewport } = useSeriesRouteSearch(search);

  return (
    <SeriesPage key={datasetId} mode="edit" resource={`dataset:${datasetId}`} datasetId={datasetId} search={search} onSearch={onSearch} viewport={viewport} />
  );
}
