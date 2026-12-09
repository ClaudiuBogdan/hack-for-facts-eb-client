import { createLazyFileRoute } from '@tanstack/react-router';
import { MapsHubPage } from '@/features/maps-hub/components/maps-hub-page';

export const Route = createLazyFileRoute('/maps/editor/')({
  component: MapsEditorHub,
});

function MapsEditorHub() {
  return <MapsHubPage tab="maps" />;
}
