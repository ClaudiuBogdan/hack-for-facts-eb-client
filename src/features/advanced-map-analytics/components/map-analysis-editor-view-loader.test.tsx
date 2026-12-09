import { describe, expect, it, vi } from 'vitest';
import userEvent from '@testing-library/user-event';
import { render, screen } from '@/test/test-utils';
import { quietLoads } from '@/lib/quiet-chunk-load';
import { MapAnalysisEditorViewLoader } from './map-analysis-editor-view-loader';
import type { MapAnalysisEditorViewProps } from './map-analysis-editor-view';

function Stand(props: Readonly<MapAnalysisEditorViewProps>) {
  return <div data-testid="analysis-view">{props.settings.unusualK}</div>;
}

describe('MapAnalysisEditorViewLoader', () => {
  it('loads the report quietly and offers to try again in place when its code does not arrive (Astra r2)', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    let quiet: boolean[] = [];
    const load = vi
      .fn<() => Promise<{ MapAnalysisEditorView: typeof Stand }>>()
      .mockImplementationOnce(() => {
        // The page's chunk recovery reloads the document for a failed load, unless it is a quiet one.
        quiet = [quietLoads.size > 0];
        return Promise.reject(new Error('Failed to fetch dynamically imported module'));
      })
      .mockImplementationOnce(() => Promise.resolve({ MapAnalysisEditorView: Stand }));
    const props = { sources: {}, settings: { unusualK: 3 }, onShowOnMap: () => {} } as unknown as MapAnalysisEditorViewProps;
    render(
      <div data-testid="workspace">
        <MapAnalysisEditorViewLoader {...props} load={load} />
      </div>
    );
    expect(await screen.findByText('The analysis could not be loaded.')).toBeInTheDocument();
    expect(quiet).toEqual([true]);
    expect(screen.getByTestId('workspace')).toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByTestId('analysis-view')).toHaveTextContent('3');
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('shows the report at once when Analiză opens again: the code loaded once is not waited for again (re-review I-1)', async () => {
    const load = vi.fn(() => Promise.resolve({ MapAnalysisEditorView: Stand }));
    const props = { sources: {}, settings: { unusualK: 2 }, onShowOnMap: () => {} } as unknown as MapAnalysisEditorViewProps;
    const first = render(<MapAnalysisEditorViewLoader {...props} load={load} />);
    expect(await screen.findByTestId('analysis-view')).toBeInTheDocument();
    first.unmount();
    // A second mount (the editor's view switched away and back) commits the view itself, never the spinner.
    render(<MapAnalysisEditorViewLoader {...props} load={load} />);
    expect(screen.getByTestId('analysis-view')).toHaveTextContent('2');
    expect(screen.queryByText('Loading analytics data...')).toBeNull();
    expect(load).toHaveBeenCalledTimes(1);
  });
});
