import { fireEvent, render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { MapAnalyticsAboutDialog } from './map-analytics-about-dialog';

vi.mock('@/components/maps/advanced-map-analytics/map-description-renderer', () => ({
  MapDescriptionRenderer: ({ description }: { description: string }) => (
    <div data-testid="description-preview">{description}</div>
  ),
}));

interface HarnessProps {
  readonly title?: string;
  readonly description?: string;
  readonly onSave?: (input: { title: string; description: string }) => void;
}

function Harness({ title = 'Budget map', description = 'Old text', onSave = vi.fn() }: HarnessProps) {
  const [open, setOpen] = useState(true);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>Reopen</button>
      <span data-testid="open-state">{open ? 'open' : 'closed'}</span>
      <MapAnalyticsAboutDialog
        open={open}
        title={title}
        description={description}
        onOpenChange={setOpen}
        onSave={(input) => {
          onSave(input);
          setOpen(false);
        }}
      />
    </>
  );
}

const titleField = () => screen.getByRole('textbox', { name: 'Title' });
const descriptionField = () => screen.getByRole('textbox', { name: 'Description' });

describe('MapAnalyticsAboutDialog', () => {
  it('seeds the draft from the map and previews it', () => {
    render(<Harness />);

    expect(screen.getByRole('dialog', { name: 'About this map' })).toBeInTheDocument();
    expect(titleField()).toHaveValue('Budget map');
    expect(titleField()).toHaveAttribute('maxLength', '120');
    expect(descriptionField()).toHaveValue('Old text');
    expect(descriptionField()).toHaveAttribute('maxLength', '2000');

    fireEvent.change(descriptionField(), { target: { value: 'New **text**' } });
    expect(screen.getByTestId('description-preview')).toHaveTextContent('New **text**');
    fireEvent.change(titleField(), { target: { value: 'Renamed map' } });
    expect(screen.getByTestId('about-map-preview-title')).toHaveTextContent('Renamed map');
  });

  it('saves the title, trimmed, and the description together', () => {
    const onSave = vi.fn();
    render(<Harness onSave={onSave} />);

    fireEvent.change(titleField(), { target: { value: '  Renamed map  ' } });
    fireEvent.change(descriptionField(), { target: { value: 'New text' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(onSave).toHaveBeenCalledWith({ title: 'Renamed map', description: 'New text' });
    expect(screen.getByTestId('open-state')).toHaveTextContent('closed');
  });

  it('closes without asking when nothing changed', () => {
    const onSave = vi.fn();
    render(<Harness onSave={onSave} />);

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(screen.getByTestId('open-state')).toHaveTextContent('closed');
    expect(onSave).not.toHaveBeenCalled();
  });

  it.each([
    ['Cancel', () => fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))],
    ['Escape', () => fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })],
    ['the close button', () => fireEvent.click(screen.getByRole('button', { name: 'Close' }))],
  ])('asks before %s discards a changed draft', (_name, close) => {
    const onSave = vi.fn();
    render(<Harness onSave={onSave} />);

    fireEvent.change(descriptionField(), { target: { value: 'Unsaved text' } });
    close();

    const confirm = screen.getByRole('alertdialog', { name: 'Discard changes?' });
    expect(screen.getByTestId('open-state')).toHaveTextContent('open');

    fireEvent.click(within(confirm).getByRole('button', { name: 'Keep editing' }));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(descriptionField()).toHaveValue('Unsaved text');

    close();
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Discard changes' }));
    expect(screen.getByTestId('open-state')).toHaveTextContent('closed');
    expect(onSave).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Reopen' }));
    expect(descriptionField()).toHaveValue('Old text');
  });

  it('disables Save and explains why when the title is empty', () => {
    render(<Harness />);

    fireEvent.change(titleField(), { target: { value: '   ' } });

    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
    expect(screen.getByText("The title can't be empty.")).toBeInTheDocument();
    expect(titleField()).toHaveAttribute('aria-invalid', 'true');
  });

  it('counts the description characters', () => {
    render(<Harness description="" />);

    expect(screen.getByText('0 / 2000')).toBeInTheDocument();
    fireEvent.change(descriptionField(), { target: { value: 'Twelve chars' } });
    expect(screen.getByText('12 / 2000')).toBeInTheDocument();
  });

  it('switches between Write and Preview on a phone', () => {
    render(<Harness />);

    const write = screen.getByRole('tab', { name: 'Write' });
    const preview = screen.getByRole('tab', { name: 'Preview' });
    expect(write).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tabpanel', { name: 'Write' })).toContainElement(descriptionField());

    fireEvent.mouseDown(preview, { button: 0 });
    fireEvent.click(preview);
    expect(preview).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tabpanel', { name: 'Preview' })).toContainElement(screen.getByTestId('description-preview'));
  });
});
