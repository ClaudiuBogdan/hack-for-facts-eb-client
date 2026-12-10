import { createLazyFileRoute } from '@tanstack/react-router';
import { MapsHubPage } from '@/features/maps-hub/components/maps-hub-page';

export const Route = createLazyFileRoute('/maps/datasets/')({
  component: MapsDatasetsHub,
});

function MapsDatasetsHub() {
  return <MapsHubPage tab="series" />;
}
