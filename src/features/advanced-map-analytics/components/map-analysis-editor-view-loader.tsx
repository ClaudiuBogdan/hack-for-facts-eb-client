import { lazy, Suspense, useState, type ComponentType } from 'react';
import { t } from '@lingui/core/macro';
import { ErrorBoundary } from '@/components/errors/ErrorBoundary';
import { LoadingSpinner } from '@/components/ui/LoadingSpinner';
import { quietImport } from '@/lib/quiet-chunk-load';
import type { MapAnalysisEditorViewProps } from './map-analysis-editor-view';

/**
 * Analiză's report, with its own code: loaded when the view opens, so a page that never opens it (an entity's map,
 * shown read-only) does not load it. Loaded quietly: a stale chunk is the view's to show, with a retry in its place,
 * never a reload of the page, which would lose an edit not yet in local storage. The workspace around it stays.
 */

type ViewModule = { readonly MapAnalysisEditorView: ComponentType<MapAnalysisEditorViewProps> };

const loadView = (): Promise<ViewModule> => import('./map-analysis-editor-view');

const lazyView = (load: () => Promise<ViewModule>) =>
  lazy(() => quietImport(load).then((module) => ({ default: module.MapAnalysisEditorView })));

/**
 * One lazy view per loader, kept across mounts: once its code is in, opening Analiză again draws the report at once,
 * never the spinner. Replaced only after a failure (`retried`).
 */
const views = new WeakMap<() => Promise<ViewModule>, ReturnType<typeof lazyView>>();

function viewOf(load: () => Promise<ViewModule>): ReturnType<typeof lazyView> {
  const known = views.get(load);
  if (known) return known;
  const view = lazyView(load);
  views.set(load, view);
  return view;
}

function retried(load: () => Promise<ViewModule>): ReturnType<typeof lazyView> {
  views.delete(load);
  return viewOf(load);
}

function AnalysisLoadFailed({ resetError }: Readonly<{ error: Error; resetError: () => void }>) {
  return (
    <div role="alert" className="flex h-full flex-col items-center justify-center gap-2 p-4 text-center text-sm">
      <p className="text-muted-foreground">{t`The analysis could not be loaded.`}</p>
      <button
        type="button"
        onClick={resetError}
        className="text-sm font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
      >
        {t`Try again`}
      </button>
    </div>
  );
}

export function MapAnalysisEditorViewLoader({
  load = loadView,
  ...props
}: Readonly<MapAnalysisEditorViewProps & { readonly load?: () => Promise<ViewModule> }>) {
  // A failed load is not tried again by the same lazy component (it keeps its rejection): a retry gets a new one.
  const [View, setView] = useState(() => viewOf(load));
  return (
    <ErrorBoundary fallback={AnalysisLoadFailed} onError={() => setView(() => retried(load))}>
      <Suspense
        fallback={
          <div className="flex h-full items-center justify-center">
            <LoadingSpinner size="lg" text={t`Loading analytics data...`} />
          </div>
        }
      >
        <View {...props} />
      </Suspense>
    </ErrorBoundary>
  );
}
