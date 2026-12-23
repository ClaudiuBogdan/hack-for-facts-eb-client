import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { createDefaultAdvancedMapAnalyticsBinsPresetConfig, AdvancedMapAnalyticsBinSchema, type AdvancedMapAnalyticsBin } from '@/schemas/advanced-map-analytics';
import { validateBinsConfig } from '@/lib/map-bins/bins';
import { AdvancedMapAnalyticsBinsList } from './advanced-map-analytics-bins-list';

function makeBin(input: Parameters<typeof AdvancedMapAnalyticsBinSchema.parse>[0]) {
  return AdvancedMapAnalyticsBinSchema.parse(input);
}

function areValidBins(bins: AdvancedMapAnalyticsBin[]): boolean {
  return validateBinsConfig({ ...createDefaultAdvancedMapAnalyticsBinsPresetConfig(), bins }).isValid;
}

describe('AdvancedMapAnalyticsBinsList', () => {
  it('uses the singular and plural for the number of bins', () => {
    const bin = makeBin({ min: 0, max: null });
    const { rerender } = render(<AdvancedMapAnalyticsBinsList bins={[bin]} onApplyBins={vi.fn()} />);
    expect(screen.getByText('1 bin')).toBeInTheDocument();
    rerender(<AdvancedMapAnalyticsBinsList bins={[makeBin({ min: -1, max: 0 }), bin]} onApplyBins={vi.fn()} />);
    expect(screen.getByText('2 bins')).toBeInTheDocument();
  });

  it('moves a label and colour down while the ranges stay in place', () => {
    const onApplyBins = vi.fn((_nextBins: AdvancedMapAnalyticsBin[]) => ({ ok: true }));
    const lowBin = makeBin({ min: 0, max: 10, label: 'Low', color: '#ff0000' });
    const highBin = makeBin({ min: 10, max: null, label: 'High', color: '#00ff00', disabled: true });

    render(<AdvancedMapAnalyticsBinsList bins={[lowBin, highBin]} onApplyBins={onApplyBins} />);

    fireEvent.click(screen.getAllByRole('button', { name: 'Move down' })[0]);

    expect(onApplyBins).toHaveBeenCalledWith([
      { ...lowBin, label: 'High', color: '#00ff00' },
      { ...highBin, label: 'Low', color: '#ff0000' },
    ]);
    const movedBins = onApplyBins.mock.calls[0]?.[0] ?? [];
    expect(areValidBins(movedBins)).toBe(true);
  });

  it('moves the open-ended last class up without changing any range', () => {
    const onApplyBins = vi.fn((_nextBins: AdvancedMapAnalyticsBin[]) => ({ ok: true }));
    const bins = [
      makeBin({ min: 0, max: 10, label: 'A', color: '#111111' }),
      makeBin({ min: 10, max: 20, label: 'B', color: '#222222' }),
      makeBin({ min: 20, max: null, label: 'C', color: '#333333' }),
    ];

    render(<AdvancedMapAnalyticsBinsList bins={bins} onApplyBins={onApplyBins} />);

    const moveUpButtons = screen.getAllByRole('button', { name: 'Move up' });
    expect(moveUpButtons[0]).toBeDisabled();
    expect(screen.getAllByRole('button', { name: 'Move down' })[2]).toBeDisabled();

    fireEvent.click(moveUpButtons[2]);

    const movedBins = onApplyBins.mock.calls[0]?.[0] ?? [];
    expect(movedBins.map((bin) => [bin.id, bin.min, bin.max])).toEqual(
      bins.map((bin) => [bin.id, bin.min, bin.max])
    );
    expect(movedBins.map((bin) => [bin.label, bin.color])).toEqual([
      ['A', '#111111'],
      ['C', '#333333'],
      ['B', '#222222'],
    ]);
    expect(areValidBins(movedBins)).toBe(true);
  });

  it('prevents deleting the last bin', () => {
    render(
      <AdvancedMapAnalyticsBinsList
        bins={[makeBin({ min: 0, max: null, label: '>=0', color: '#ff0000' })]}
        onApplyBins={() => ({ ok: true })}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Delete bin' }));

    expect(screen.getByText('At least one bin is required.')).toBeInTheDocument();
  });

  it('does not report a refused delete as an invalid draft and drops the message when the classes change', () => {
    const onInvalidDraftStateChange = vi.fn();
    const onlyBin = makeBin({ min: 0, max: null, label: '>=0', color: '#ff0000' });
    const { rerender } = render(
      <AdvancedMapAnalyticsBinsList
        bins={[onlyBin]}
        onApplyBins={() => ({ ok: true })}
        onInvalidDraftStateChange={onInvalidDraftStateChange}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Delete bin' }));

    expect(screen.getByText('At least one bin is required.')).toBeInTheDocument();
    expect(onInvalidDraftStateChange).not.toHaveBeenCalledWith(true);

    rerender(
      <AdvancedMapAnalyticsBinsList
        bins={[{ ...onlyBin, label: 'All values' }]}
        onApplyBins={() => ({ ok: true })}
        onInvalidDraftStateChange={onInvalidDraftStateChange}
      />
    );

    expect(screen.queryByText('At least one bin is required.')).not.toBeInTheDocument();
  });

  it('clears a refused value message once the value is fixed and reports no invalid draft', () => {
    const onInvalidDraftStateChange = vi.fn();
    render(
      <AdvancedMapAnalyticsBinsList
        bins={[
          makeBin({ min: 0, max: 100, label: '0-100', color: '#ff0000' }),
          makeBin({ min: 100, max: null, label: '>=100', color: '#00ff00' }),
        ]}
        onApplyBins={() => ({ ok: true })}
        onInvalidDraftStateChange={onInvalidDraftStateChange}
      />
    );

    const minInputs = screen.getAllByPlaceholderText('Min');
    fireEvent.change(minInputs[1], { target: { value: '' } });
    fireEvent.blur(minInputs[1]);
    expect(screen.getByText('Bin 2 min must be a finite number.')).toBeInTheDocument();
    expect(onInvalidDraftStateChange).toHaveBeenLastCalledWith(true);

    fireEvent.change(minInputs[1], { target: { value: '120' } });
    fireEvent.blur(minInputs[1]);

    expect(screen.queryByText('Bin 2 min must be a finite number.')).not.toBeInTheDocument();
    expect(onInvalidDraftStateChange).toHaveBeenLastCalledWith(false);
  });

  it('shows inline error when apply callback rejects invalid update', () => {
    render(
      <AdvancedMapAnalyticsBinsList
        bins={[
          makeBin({ min: 0, max: 100, label: '0-100', color: '#ff0000' }),
          makeBin({ min: 100, max: null, label: '>=100', color: '#00ff00' }),
        ]}
        onApplyBins={() => ({ ok: false, error: 'Bins overlap.' })}
      />
    );

    const minInputs = screen.getAllByPlaceholderText('Min');
    fireEvent.change(minInputs[1], { target: { value: '50' } });
    fireEvent.blur(minInputs[1]);

    expect(screen.getByText('Bins overlap.')).toBeInTheDocument();
  });

  it('rejects blank min input instead of coercing to zero', () => {
    const onApplyBins = vi.fn(() => ({ ok: true }));

    render(
      <AdvancedMapAnalyticsBinsList
        bins={[
          makeBin({ min: 0, max: 100, label: '0-100', color: '#ff0000' }),
          makeBin({ min: 100, max: null, label: '>=100', color: '#00ff00' }),
        ]}
        onApplyBins={onApplyBins}
      />
    );

    const minInputs = screen.getAllByPlaceholderText('Min');
    fireEvent.change(minInputs[1], { target: { value: '' } });
    fireEvent.blur(minInputs[1]);

    expect(screen.getByText('Bin 2 min must be a finite number.')).toBeInTheDocument();
    expect(onApplyBins).not.toHaveBeenCalled();
  });

  it('does not mutate source bins when reorder commit is rejected', () => {
    const originalBins = [
      makeBin({ min: 0, max: 10, label: '0-10', color: '#ff0000' }),
      makeBin({ min: 10, max: null, label: '', color: '#00ff00' }),
    ];

    render(
      <AdvancedMapAnalyticsBinsList
        bins={originalBins}
        onApplyBins={() => ({ ok: false, error: 'Invalid reorder.' })}
      />
    );

    fireEvent.click(screen.getAllByRole('button', { name: 'Move down' })[0]);

    expect(screen.getByText('Invalid reorder.')).toBeInTheDocument();
    expect(originalBins[0]).toMatchObject({ min: 0, max: 10, label: '0-10', color: '#ff0000' });
    expect(originalBins[1]).toMatchObject({ min: 10, max: null, label: '', color: '#00ff00' });
  });

  it('applies disabled toggle for a bin group', () => {
    const onApplyBins = vi.fn(() => ({ ok: true }));
    const firstBin = makeBin({ min: 0, max: 100, label: '0-100', color: '#ff0000' });
    const secondBin = makeBin({ min: 100, max: null, label: '>=100', color: '#00ff00' });

    render(
      <AdvancedMapAnalyticsBinsList
        bins={[firstBin, secondBin]}
        onApplyBins={onApplyBins}
      />
    );

    fireEvent.click(screen.getAllByRole('button', { name: 'Disable bin' })[0]);

    expect(onApplyBins).toHaveBeenCalledWith([
      { ...firstBin, disabled: true },
      secondBin,
    ]);
  });
});
