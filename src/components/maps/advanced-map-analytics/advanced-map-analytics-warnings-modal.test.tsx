import { useState } from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { AdvancedMapAnalyticsWarningsModal } from './advanced-map-analytics-warnings-modal';

const problem = { key: 'a', title: 'Cheltuieli', text: 'Some values could not be calculated.' };
const note = { key: 'b', title: 'Populație', text: '12 places use an older population, the oldest from 2023.' };

describe('AdvancedMapAnalyticsWarningsModal', () => {
  it('lists the problems first, then the notes, each with what it is about', () => {
    render(<AdvancedMapAnalyticsWarningsModal open lines={{ problems: [problem], notes: [note] }} onOpenChange={vi.fn()} />);
    const dialog = screen.getByRole('dialog', { name: 'Warnings about the data' });
    expect(within(dialog).getAllByRole('listitem').map((item) => item.textContent)).toEqual([`${problem.title}${problem.text}`, `${note.title}${note.text}`]);
  });

  it('is titled as notes when nothing is wrong', () => {
    render(<AdvancedMapAnalyticsWarningsModal open lines={{ problems: [], notes: [note] }} onOpenChange={vi.fn()} />);
    expect(screen.getByRole('dialog', { name: 'Notes about the data' })).toBeInTheDocument();
  });

  it('gives the focus back to the button that opened it', async () => {
    function Page() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <button type="button" onClick={() => setOpen(true)}>
            Open
          </button>
          <AdvancedMapAnalyticsWarningsModal open={open} lines={{ problems: [problem], notes: [] }} onOpenChange={setOpen} />
        </>
      );
    }
    render(<Page />);
    const opener = screen.getByRole('button', { name: 'Open' });
    opener.focus();
    fireEvent.click(opener);
    fireEvent.keyDown(await screen.findByRole('dialog'), { key: 'Escape' });
    await waitFor(() => expect(opener).toHaveFocus());
  });

  it('says so when the last warning goes away while it is open', () => {
    render(<AdvancedMapAnalyticsWarningsModal open lines={{ problems: [], notes: [] }} onOpenChange={vi.fn()} />);
    expect(screen.getByText('No warnings.')).toBeInTheDocument();
  });
});
