import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
  AdvancedMapAnalyticsBinSchema,
  createDefaultAdvancedMapAnalyticsBinsPreset,
  type AdvancedMapAnalyticsBinsPreset,
} from '@/schemas/advanced-map-analytics';
import { AdvancedMapAnalyticsBinsModal } from './advanced-map-analytics-bins-modal';

const ACTIVE_VALUES = new Map<string, string | number | undefined>([
  ['1017', 12],
  ['1026', 48],
  ['1035', 95],
  ['1044', undefined],
]);

function getAppliedPreset(onApplyPreset: ReturnType<typeof vi.fn>): AdvancedMapAnalyticsBinsPreset {
  const appliedPreset = onApplyPreset.mock.calls[0]?.[0] as AdvancedMapAnalyticsBinsPreset | undefined;
  if (!appliedPreset) {
    throw new Error('Expected the preset to be applied');
  }
  return appliedPreset;
}

function createPreset() {
  const preset = createDefaultAdvancedMapAnalyticsBinsPreset('Execution bins');
  preset.config.bins = [
    AdvancedMapAnalyticsBinSchema.parse({ min: 0, max: 100, label: '0-100', color: '#ff0000' }),
    AdvancedMapAnalyticsBinSchema.parse({ min: 100, max: null, label: '>=100', color: '#00ff00' }),
  ];
  return preset;
}

function createContinuousPreset() {
  const preset = createPreset();
  preset.config.intervalMode = 'continuous';
  preset.config.continuousPercentiles = {
    min: 7.5,
    max: 92.25,
  };
  return preset;
}

describe('AdvancedMapAnalyticsBinsModal', () => {
  it('renders editor sections and active series summary', () => {
    render(
      <AdvancedMapAnalyticsBinsModal
        open={true}
        preset={createPreset()}
        activeSeriesLabel="Execution analytics"
        activeSeriesValues={new Map()}
        onOpenChange={vi.fn()}
        onApplyPreset={() => ({ ok: true })}
      />
    );

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Edit Bins Preset', level: 2 })).toBeInTheDocument();
    expect(screen.getByText('Active data series')).toBeInTheDocument();
    expect(screen.getByText('Execution analytics')).toBeInTheDocument();
    expect(screen.getByText('No data')).toBeInTheDocument();
  });

  it('keeps edits local and commits on close', () => {
    const onApplyPreset = vi.fn().mockReturnValue({ ok: true });

    render(
      <AdvancedMapAnalyticsBinsModal
        open={true}
        preset={createPreset()}
        activeSeriesLabel="Execution analytics"
        activeSeriesValues={new Map()}
        onOpenChange={vi.fn()}
        onApplyPreset={onApplyPreset}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    expect(onApplyPreset).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onApplyPreset).toHaveBeenCalledTimes(1);
  });

  it('renders validation errors block', () => {
    const invalidPreset = createPreset();
    invalidPreset.config.bins = [
      AdvancedMapAnalyticsBinSchema.parse({ min: 0, max: 10, label: '0-10', color: '#ff0000' }),
      AdvancedMapAnalyticsBinSchema.parse({ min: 9, max: null, label: '>=9', color: '#00ff00' }),
    ];

    render(
      <AdvancedMapAnalyticsBinsModal
        open={true}
        preset={invalidPreset}
        activeSeriesLabel="Execution analytics"
        activeSeriesValues={new Map()}
        onOpenChange={vi.fn()}
        onApplyPreset={() => ({ ok: true })}
      />
    );

    expect(screen.getByText('Validation errors')).toBeInTheDocument();
    expect(screen.getByText(/overlaps with bin/i)).toBeInTheDocument();
  });

  it('commits bins title edits on close', () => {
    const onApplyPreset = vi.fn().mockReturnValue({ ok: true });

    render(
      <AdvancedMapAnalyticsBinsModal
        open={true}
        preset={createPreset()}
        activeSeriesLabel="Execution analytics"
        activeSeriesValues={new Map()}
        onOpenChange={vi.fn()}
        onApplyPreset={onApplyPreset}
      />
    );

    fireEvent.change(screen.getByLabelText('Bins title'), {
      target: { value: 'Revenue bands' },
    });
    expect(onApplyPreset).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Close' }));

    expect(onApplyPreset).toHaveBeenCalledWith(
      expect.objectContaining({
        config: expect.objectContaining({
          title: 'Revenue bands',
        }),
      })
    );
  });

  it('commits preset label edits on close', () => {
    const onApplyPreset = vi.fn().mockReturnValue({ ok: true });

    render(
      <AdvancedMapAnalyticsBinsModal
        open={true}
        preset={createPreset()}
        activeSeriesLabel="Execution analytics"
        activeSeriesValues={new Map()}
        onOpenChange={vi.fn()}
        onApplyPreset={onApplyPreset}
      />
    );

    fireEvent.change(screen.getByLabelText('Preset label'), {
      target: { value: 'Updated label' },
    });
    expect(onApplyPreset).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Close' }));

    expect(onApplyPreset).toHaveBeenCalledWith(
      expect.objectContaining({
        label: 'Updated label',
      })
    );
  });

  it('keeps modal open while editing bin range fields', () => {
    const onApplyPreset = vi.fn().mockReturnValue({ ok: true });

    render(
      <AdvancedMapAnalyticsBinsModal
        open={true}
        preset={createPreset()}
        activeSeriesLabel="Execution analytics"
        activeSeriesValues={new Map()}
        onOpenChange={vi.fn()}
        onApplyPreset={onApplyPreset}
      />
    );

    const minInputs = screen.getAllByPlaceholderText('Min');
    fireEvent.change(minInputs[0], { target: { value: '12' } });
    fireEvent.blur(minInputs[0]);

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(onApplyPreset).not.toHaveBeenCalled();
  });

  it('updates gradient anchors without crashing and commits on close', () => {
    const onApplyPreset = vi.fn().mockReturnValue({ ok: true });

    render(
      <AdvancedMapAnalyticsBinsModal
        open={true}
        preset={createPreset()}
        activeSeriesLabel="Execution analytics"
        activeSeriesValues={new Map()}
        onOpenChange={vi.fn()}
        onApplyPreset={onApplyPreset}
      />
    );

    const startColorInput = document.querySelector<HTMLInputElement>(
      '#advanced-map-analytics-bins-gradient-start'
    );
    const endColorInput = document.querySelector<HTMLInputElement>(
      '#advanced-map-analytics-bins-gradient-end'
    );

    if (!startColorInput || !endColorInput) {
      throw new Error('Expected gradient color inputs to be rendered');
    }

    fireEvent.change(startColorInput, { target: { value: '#112233' } });
    fireEvent.change(endColorInput, { target: { value: '#445566' } });

    fireEvent.click(screen.getByRole('button', { name: 'Close' }));

    expect(onApplyPreset).toHaveBeenCalledWith(
      expect.objectContaining({
        config: expect.objectContaining({
          gradient: expect.objectContaining({
            startColor: '#112233',
            endColor: '#445566',
          }),
        }),
      })
    );
  });

  it('switches gradient anchor colors with the swap button', () => {
    const onApplyPreset = vi.fn().mockReturnValue({ ok: true });

    render(
      <AdvancedMapAnalyticsBinsModal
        open={true}
        preset={createPreset()}
        activeSeriesLabel="Execution analytics"
        activeSeriesValues={new Map()}
        onOpenChange={vi.fn()}
        onApplyPreset={onApplyPreset}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Switch gradient colors' }));
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));

    expect(onApplyPreset).toHaveBeenCalledWith(
      expect.objectContaining({
        config: expect.objectContaining({
          gradient: expect.objectContaining({
            startColor: '#d7301f',
            endColor: '#fff7bc',
          }),
        }),
      })
    );
  });

  it('opens an existing empty preset as stored and keeps the prompt when it is closed untouched', () => {
    const onApplyPreset = vi.fn().mockReturnValue({ ok: true });
    const onOpenChange = vi.fn();

    render(
      <AdvancedMapAnalyticsBinsModal
        open={true}
        preset={createDefaultAdvancedMapAnalyticsBinsPreset('Preset 2')}
        activeSeriesLabel="Execution analytics"
        activeSeriesValues={ACTIVE_VALUES}
        onOpenChange={onOpenChange}
        onApplyPreset={onApplyPreset}
      />
    );

    expect(screen.queryAllByPlaceholderText('Min')).toHaveLength(0);

    fireEvent.click(screen.getByRole('button', { name: 'Close' }));

    expect(screen.getByText('Discard local edits?')).toBeInTheDocument();
    expect(onApplyPreset).not.toHaveBeenCalled();
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it('closes an untouched new preset without asking when it has no classes', () => {
    const onApplyPreset = vi.fn().mockReturnValue({ ok: true });
    const onOpenChange = vi.fn();

    render(
      <AdvancedMapAnalyticsBinsModal
        open={true}
        preset={createDefaultAdvancedMapAnalyticsBinsPreset('Preset 2')}
        isNewPreset={true}
        activeSeriesLabel="Execution analytics"
        activeSeriesValues={new Map()}
        onOpenChange={onOpenChange}
        onApplyPreset={onApplyPreset}
      />
    );

    expect(screen.queryAllByPlaceholderText('Min')).toHaveLength(0);

    fireEvent.click(screen.getByRole('button', { name: 'Close' }));

    expect(screen.queryByText('Discard local edits?')).not.toBeInTheDocument();
    expect(onApplyPreset).not.toHaveBeenCalled();
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('still asks before discarding an edited new preset that has no classes', () => {
    const onApplyPreset = vi.fn().mockReturnValue({ ok: true });
    const onOpenChange = vi.fn();

    render(
      <AdvancedMapAnalyticsBinsModal
        open={true}
        preset={createDefaultAdvancedMapAnalyticsBinsPreset('Preset 2')}
        isNewPreset={true}
        activeSeriesLabel="Execution analytics"
        activeSeriesValues={new Map()}
        onOpenChange={onOpenChange}
        onApplyPreset={onApplyPreset}
      />
    );

    fireEvent.change(screen.getByLabelText('Preset label'), {
      target: { value: 'Renamed' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));

    expect(screen.getByText('Discard local edits?')).toBeInTheDocument();
    expect(onApplyPreset).not.toHaveBeenCalled();
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it('closes without asking after a failed regenerate leaves valid classes', () => {
    const onApplyPreset = vi.fn().mockReturnValue({ ok: true });
    const onOpenChange = vi.fn();

    render(
      <AdvancedMapAnalyticsBinsModal
        open={true}
        preset={createPreset()}
        activeSeriesLabel="Execution analytics"
        activeSeriesValues={new Map()}
        onOpenChange={onOpenChange}
        onApplyPreset={onApplyPreset}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Regenerate from active data' }));
    expect(screen.getByText('Cannot generate numeric bins for the active values.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Close' }));

    expect(screen.queryByText('Discard local edits?')).not.toBeInTheDocument();
    expect(onApplyPreset).toHaveBeenCalledTimes(1);
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('closes without asking after a refused delete of the last class', () => {
    const onApplyPreset = vi.fn().mockReturnValue({ ok: true });
    const onOpenChange = vi.fn();
    const preset = createPreset();
    preset.config.bins = [AdvancedMapAnalyticsBinSchema.parse({ min: 0, max: null, label: 'All', color: '#ff0000' })];

    render(
      <AdvancedMapAnalyticsBinsModal
        open={true}
        preset={preset}
        activeSeriesLabel="Execution analytics"
        activeSeriesValues={new Map()}
        onOpenChange={onOpenChange}
        onApplyPreset={onApplyPreset}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Delete bin' }));
    expect(screen.getByText('At least one bin is required.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Close' }));

    expect(screen.queryByText('Discard local edits?')).not.toBeInTheDocument();
    expect(onApplyPreset).toHaveBeenCalledTimes(1);
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('clears a refused delete message when the preset is edited outside the class list', () => {
    const preset = createPreset();
    preset.config.bins = [AdvancedMapAnalyticsBinSchema.parse({ min: 0, max: null, label: 'All', color: '#ff0000' })];

    render(
      <AdvancedMapAnalyticsBinsModal
        open={true}
        preset={preset}
        activeSeriesLabel="Execution analytics"
        activeSeriesValues={new Map()}
        onOpenChange={vi.fn()}
        onApplyPreset={() => ({ ok: true })}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Delete bin' }));
    expect(screen.getByText('At least one bin is required.')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Bins title'), {
      target: { value: 'Revenue bands' },
    });

    expect(screen.queryByText('At least one bin is required.')).not.toBeInTheDocument();
  });

  it('clears a rejected class count message once the count is fixed and closes without asking', () => {
    const onApplyPreset = vi.fn().mockReturnValue({ ok: true });
    const onOpenChange = vi.fn();

    render(
      <AdvancedMapAnalyticsBinsModal
        open={true}
        preset={createPreset()}
        activeSeriesLabel="Execution analytics"
        activeSeriesValues={new Map()}
        onOpenChange={onOpenChange}
        onApplyPreset={onApplyPreset}
      />
    );

    const countInput = screen.getByLabelText('Default bin count');
    fireEvent.change(countInput, { target: { value: '0' } });
    fireEvent.blur(countInput);
    const countMessage = 'Default bin count must be an integer greater than or equal to 1.';
    expect(screen.getByText(countMessage)).toBeInTheDocument();

    fireEvent.change(countInput, { target: { value: '3' } });
    fireEvent.blur(countInput);
    expect(screen.queryByText(countMessage)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Close' }));

    expect(screen.queryByText('Discard local edits?')).not.toBeInTheDocument();
    expect(getAppliedPreset(onApplyPreset).config.defaultBinCount).toBe(3);
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('still asks before discarding a draft whose classes are invalid', () => {
    const onApplyPreset = vi.fn().mockReturnValue({ ok: true });
    const onOpenChange = vi.fn();

    render(
      <AdvancedMapAnalyticsBinsModal
        open={true}
        preset={createPreset()}
        activeSeriesLabel="Execution analytics"
        activeSeriesValues={new Map()}
        onOpenChange={onOpenChange}
        onApplyPreset={onApplyPreset}
      />
    );

    const minInputs = screen.getAllByPlaceholderText('Min');
    fireEvent.change(minInputs[1], { target: { value: '50' } });
    fireEvent.blur(minInputs[1]);
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));

    expect(screen.getByText('Discard local edits?')).toBeInTheDocument();
    expect(onApplyPreset).not.toHaveBeenCalled();
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it('asks before closing with Escape when a typed range that was not yet committed is invalid', () => {
    const onApplyPreset = vi.fn().mockReturnValue({ ok: true });
    const onOpenChange = vi.fn();

    render(
      <AdvancedMapAnalyticsBinsModal
        open={true}
        preset={createPreset()}
        activeSeriesLabel="Execution analytics"
        activeSeriesValues={new Map()}
        onOpenChange={onOpenChange}
        onApplyPreset={onApplyPreset}
      />
    );

    const secondMinInput = screen.getAllByPlaceholderText('Min')[1];
    fireEvent.change(secondMinInput, { target: { value: '50' } });
    fireEvent.keyDown(secondMinInput, { key: 'Escape' });

    expect(screen.getByText('Discard local edits?')).toBeInTheDocument();
    expect(onApplyPreset).not.toHaveBeenCalled();
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it('saves typed ranges that were not yet committed when closing with Escape', () => {
    const onApplyPreset = vi.fn().mockReturnValue({ ok: true });
    const onOpenChange = vi.fn();

    render(
      <AdvancedMapAnalyticsBinsModal
        open={true}
        preset={createPreset()}
        activeSeriesLabel="Execution analytics"
        activeSeriesValues={new Map()}
        onOpenChange={onOpenChange}
        onApplyPreset={onApplyPreset}
      />
    );

    fireEvent.change(screen.getAllByPlaceholderText('Max')[0], { target: { value: '80' } });
    const secondMinInput = screen.getAllByPlaceholderText('Min')[1];
    fireEvent.change(secondMinInput, { target: { value: '150' } });
    fireEvent.keyDown(secondMinInput, { key: 'Escape' });

    expect(screen.queryByText('Discard local edits?')).not.toBeInTheDocument();
    const appliedBins = getAppliedPreset(onApplyPreset).config.bins;
    expect(appliedBins.map((bin) => [bin.min, bin.max])).toEqual([
      [0, 80],
      [150, null],
    ]);
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('shows percentile inputs and hides bins section in continuous mode', () => {
    render(
      <AdvancedMapAnalyticsBinsModal
        open={true}
        preset={createContinuousPreset()}
        activeSeriesLabel="Execution analytics"
        activeSeriesValues={new Map()}
        onOpenChange={vi.fn()}
        onApplyPreset={() => ({ ok: true })}
      />
    );

    expect(screen.getByLabelText('Min percentile')).toHaveValue(7.5);
    expect(screen.getByLabelText('Max percentile')).toHaveValue(92.25);
    expect(screen.queryByRole('button', { name: 'Regenerate from active data' })).not.toBeInTheDocument();
  });

  it('commits normalized continuous percentile bounds on blur', () => {
    const onApplyPreset = vi.fn().mockReturnValue({ ok: true });

    render(
      <AdvancedMapAnalyticsBinsModal
        open={true}
        preset={createContinuousPreset()}
        activeSeriesLabel="Execution analytics"
        activeSeriesValues={new Map()}
        onOpenChange={vi.fn()}
        onApplyPreset={onApplyPreset}
      />
    );

    const minInput = screen.getByLabelText('Min percentile');
    fireEvent.change(minInput, { target: { value: '100' } });
    fireEvent.blur(minInput);

    const maxInput = screen.getByLabelText('Max percentile');
    fireEvent.change(maxInput, { target: { value: '95.5' } });
    fireEvent.blur(maxInput);

    fireEvent.click(screen.getByRole('button', { name: 'Close' }));

    expect(onApplyPreset).toHaveBeenCalledWith(
      expect.objectContaining({
        config: expect.objectContaining({
          continuousPercentiles: expect.objectContaining({
            min: expect.any(Number),
            max: 95.5,
          }),
        }),
      })
    );

    const committedConfig = onApplyPreset.mock.calls[0]?.[0]?.config;
    expect(committedConfig.continuousPercentiles.min).toBeLessThan(
      committedConfig.continuousPercentiles.max
    );
  });
});
