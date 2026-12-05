import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

describe('MapAnalyticsSaveSnapshotDialog', () => {
  it('submits only the note, with no visibility control', async () => {
    const onConfirm = vi.fn().mockResolvedValue(undefined);
    const onOpenChange = vi.fn();
    const { MapAnalyticsSaveSnapshotDialog } = await import('./map-analytics-save-snapshot-dialog');

    render(
      <MapAnalyticsSaveSnapshotDialog
        open
        defaultVisibility="private"
        isPending={false}
        onOpenChange={onOpenChange}
        onConfirm={onConfirm}
      />
    );

    expect(screen.queryByRole('switch')).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Snapshot note'), {
      target: { value: 'checkpoint A' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save snapshot' }));

    await waitFor(() => {
      expect(onConfirm).toHaveBeenCalledTimes(1);
    });
    expect(onConfirm.mock.calls[0]?.[0]).toEqual({ description: 'checkpoint A' });
    expect(onConfirm.mock.calls[0]?.[0]).not.toHaveProperty('stateAtSave');
  });

  it('states that a private map stays private and leaves out the public-dataset warning', async () => {
    const { MapAnalyticsSaveSnapshotDialog } = await import('./map-analytics-save-snapshot-dialog');

    render(
      <MapAnalyticsSaveSnapshotDialog
        open
        defaultVisibility="private"
        isPending={false}
        publicVisibilityErrorMessage="Public maps can use only unlisted or public datasets."
        onOpenChange={vi.fn()}
        onConfirm={vi.fn()}
      />
    );

    expect(screen.getByText('This map is private. Only you can open it.')).toBeInTheDocument();
    expect(screen.queryByText('Public maps can use only unlisted or public datasets.')).not.toBeInTheDocument();
    expect(screen.queryByRole('switch')).not.toBeInTheDocument();
  });

  it('states that a public map shows the saved version and keeps the public-dataset warning', async () => {
    const onConfirm = vi.fn().mockResolvedValue(undefined);
    const { MapAnalyticsSaveSnapshotDialog } = await import('./map-analytics-save-snapshot-dialog');

    render(
      <MapAnalyticsSaveSnapshotDialog
        open
        defaultVisibility="public"
        isPending={false}
        publicVisibilityErrorMessage="Public maps can use only unlisted or public datasets."
        onOpenChange={vi.fn()}
        onConfirm={onConfirm}
      />
    );

    expect(
      screen.getByText('This map is public. Anyone with the link sees the saved version.')
    ).toBeInTheDocument();
    expect(screen.getByText('Public maps can use only unlisted or public datasets.')).toBeInTheDocument();
    expect(screen.queryByRole('switch')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Save snapshot' }));

    await waitFor(() => {
      expect(onConfirm).toHaveBeenCalledTimes(1);
    });
    expect(onConfirm.mock.calls[0]?.[0]).toEqual({ description: null });
  });
});
