import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { AdvancedMapAnalyticsWarningsModal } from './advanced-map-analytics-warnings-modal';
import type { MapSeriesWarning } from '@/lib/map-series/interfaces';

describe('AdvancedMapAnalyticsWarningsModal', () => {
  it('renders empty state when there are no warnings', () => {
    render(
      <AdvancedMapAnalyticsWarningsModal
        open={true}
        warnings={[]}
        onOpenChange={vi.fn()}
      />
    );

    expect(screen.getByText('Warnings')).toBeInTheDocument();
    expect(screen.getByText('No warnings.')).toBeInTheDocument();
  });

  it('names statistics and bin warnings and handles future codes without displaying raw keys', () => {
    const warnings: MapSeriesWarning[] = [
      { type: 'value_filter_invalid_rule', message: 'Details', details: { reason: 'value_filter_stats_insufficient_sample' } },
      { type: 'bins_invalid_config', message: 'Details' },
      { type: 'future_code', message: 'Details' },
    ];
    render(<AdvancedMapAnalyticsWarningsModal open warnings={warnings} onOpenChange={vi.fn()} />);
    expect(screen.getByText('Invalid filter rule')).toBeInTheDocument();
    expect(screen.getByText(/Too few values/)).toBeInTheDocument();
    expect(screen.getByText('Invalid bins configuration')).toBeInTheDocument();
    expect(screen.getByText('Warning')).toBeInTheDocument();
    expect(screen.queryByText(/value_filter_stats|bins_invalid_config|future_code/)).not.toBeInTheDocument();
  });

  it('renders full warning entries with context and details', () => {
    const warnings: MapSeriesWarning[] = [
      {
        type: 'divide_by_zero',
        message: 'Division by zero in calc-series',
        seriesId: 'calc-series',
        dependencySeriesId: 'base-series',
        sirutaCode: '12345',
        details: { operation: 'divide', numerator: 100, denominator: 0 },
      },
    ];

    render(
      <AdvancedMapAnalyticsWarningsModal
        open={true}
        warnings={warnings}
        onOpenChange={vi.fn()}
      />
    );

    expect(screen.getByText('Division by zero')).toBeInTheDocument();
    expect(screen.queryByText(/divide_by_zero/)).not.toBeInTheDocument();
    expect(screen.getByText('Division by zero in calc-series')).toBeInTheDocument();
    expect(screen.getByText('Series: calc-series')).toBeInTheDocument();
    expect(screen.getByText('Dependency: base-series')).toBeInTheDocument();
    expect(screen.getByText('SIRUTA: 12345')).toBeInTheDocument();
    expect(screen.getByText(/"operation":\s*"divide"/)).toBeInTheDocument();
  });
});
