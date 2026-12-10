import type { ComponentProps, ReactNode } from 'react';
import { fireEvent, render, screen, within } from '@/test/test-utils';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { MapAnalyticsEntityDetailsPanel, type MapAnalyticsEntityGroupContext } from './map-analytics-entity-details-panel';

class ResizeObserverMock {
  observe = vi.fn();
  unobserve = vi.fn();
  disconnect = vi.fn();
}

globalThis.ResizeObserver = ResizeObserverMock;

// The router's Link as the anchor it renders: the path with its params, then the search.
vi.mock('@tanstack/react-router', () => ({
  Link: ({
    children,
    to,
    params,
    search,
    ...rest
  }: Readonly<{ children: ReactNode; to: string; params?: Record<string, string>; search?: Record<string, string> } & Record<string, unknown>>) => {
    const path = Object.entries(params ?? {}).reduce((href, [key, value]) => href.replace(`$${key}`, value), to);
    const query = new URLSearchParams(search).toString();
    return (
      <a href={query ? `${path}?${query}` : path} {...rest}>
        {children}
      </a>
    );
  },
}));

type PanelProps = ComponentProps<typeof MapAnalyticsEntityDetailsPanel>;

/** Nodes a test adds to the page beside the panel (the map, a menu, a dialog): gone after each test, pass or fail. */
const appended: HTMLElement[] = [];
function appendToPage(element: HTMLElement): HTMLElement {
  appended.push(element);
  document.body.append(element);
  return element;
}
afterEach(() => {
  for (const element of appended.splice(0)) element.remove();
});

const SELECTION: PanelProps['selection'] = {
  countyName: 'Ialomita',
  entityCui: '423193',
  sirutaCode: '100923',
  title: 'Comuna Axintele',
  uatName: 'Axintele',
};

const SERIES_ROWS: PanelProps['seriesRows'] = [
  { id: 'series_budget', isActive: false, label: 'Budget', value: '1.2k RON' },
  { id: 'series_population', isActive: true, label: 'Population', value: '8.15k inhabitants' },
  { id: 'series_schools', isActive: false, label: 'Schools', value: '3' },
];

const GROUP_CONTEXT: MapAnalyticsEntityGroupContext = {
  groupLabel: 'Puiesti cluster',
  groupSeriesRows: [{ id: 'series_1', isActive: true, label: 'Population', value: '31.2k inhabitants' }],
  memberCount: 2,
  memberRows: [
    { label: 'Axintele', sirutaCode: '100923', value: '8150', formattedValue: '8.15k inhabitants', isSelected: true },
    { label: 'Balaciu', sirutaCode: '101010', value: '12000', formattedValue: '12k inhabitants', isSelected: false },
  ],
  memberPreviewLabels: ['Axintele', 'Balaciu'],
  selectedUatName: 'Axintele',
  uatSeriesRows: [{ id: 'series_1', isActive: true, label: 'Population', value: '8.15k inhabitants' }],
  workspaceLabel: 'Metro areas',
};

function renderPanel(props: Partial<PanelProps> = {}) {
  const onClose = vi.fn();
  const panelProps: PanelProps = {
    isProfileLoading: false,
    onClose,
    profile: null,
    selection: SELECTION,
    seriesRows: SERIES_ROWS,
    ...props,
  };
  const view = render(<MapAnalyticsEntityDetailsPanel {...panelProps} />);
  return {
    ...view,
    onClose,
    panel: screen.getByTestId('map-entity-details-panel'),
    rerenderWith: (next: Partial<PanelProps>) => view.rerender(<MapAnalyticsEntityDetailsPanel {...panelProps} {...next} />),
  };
}

describe('MapAnalyticsEntityDetailsPanel', () => {
  it('links the name to the UAT page in a new tab when there is a CUI', () => {
    // The tests read in English (the Lingui stand-in): the UAT page keeps lang=en.
    const { panel } = renderPanel();
    // The section is named by the place's name alone, not the link's new-tab note.
    expect(screen.getByRole('region', { name: 'Comuna Axintele' })).toBe(panel);

    const heading = within(panel).getByRole('heading', { level: 2 });
    const nameLink = within(heading).getByRole('link', { name: 'Comuna Axintele (opens in a new tab)' });
    expect(nameLink).toHaveAttribute('href', '/entities/423193?lang=en');
    expect(nameLink).toHaveAttribute('target', '_blank');
    expect(nameLink).toHaveAttribute('rel', expect.stringContaining('noopener'));
    expect(within(panel).getByText('Ialomita')).toBeInTheDocument();

    const footLink = within(panel).getByRole('link', { name: 'Open the UAT page (opens in a new tab)' });
    expect(footLink).toHaveAttribute('href', '/entities/423193?lang=en');
    expect(footLink).toHaveAttribute('target', '_blank');
  });

  it('shows the name as plain text, and no CUI or UAT page, without a CUI', () => {
    const { panel } = renderPanel({
      selection: { ...SELECTION, entityCui: undefined },
    });

    const heading = within(panel).getByRole('heading', { level: 2, name: 'Comuna Axintele' });
    expect(within(heading).queryByRole('link')).not.toBeInTheDocument();
    expect(within(panel).queryByRole('link')).not.toBeInTheDocument();
    expect(within(panel).getByTestId('map-entity-identifiers')).toHaveTextContent(/^SIRUTA 100923$/);
  });

  it('puts SIRUTA and CUI in one line', () => {
    const { panel } = renderPanel();

    expect(within(panel).getByTestId('map-entity-identifiers')).toHaveTextContent('SIRUTA 100923 · CUI 423193');
  });

  it('shows the active series’ value first, then the other series one line each', () => {
    const { panel } = renderPanel();

    const mainValue = within(panel).getByTestId('map-entity-main-value');
    expect(mainValue).toHaveTextContent('8.15k inhabitants');
    const firstValue = within(panel).getAllByText(/inhabitants|RON|^3$/)[0];
    expect(firstValue).toBe(mainValue);

    const others = within(panel).getAllByRole('term').map((term) => term.textContent);
    expect(others).toEqual(['Budget', 'Schools']);
    expect(within(panel).getByText('1.2k RON')).toBeInTheDocument();
  });

  it('has no tracked capitals, chip, lede or empty-state sentences', () => {
    const { panel } = renderPanel({ seriesRows: [] });

    expect(within(panel).queryByText('Selected UAT')).not.toBeInTheDocument();
    expect(within(panel).queryByText(/Inspect the live values/)).not.toBeInTheDocument();
    expect(within(panel).queryByText(/Enable at least one series/)).not.toBeInTheDocument();
    expect(within(panel).queryByText(/profile details/i)).not.toBeInTheDocument();
    expect(panel.innerHTML).not.toContain('uppercase');
  });

  it('has no profile section when none of its fields exist', () => {
    const { panel } = renderPanel({
      profile: {
        leader_name: null,
        leader_title: null,
        address_raw: null,
        address_locality: null,
        official_email: null,
        phone_primary: null,
        website_url: null,
      } as unknown as PanelProps['profile'],
    });

    expect(within(panel).queryByTestId('map-entity-profile')).not.toBeInTheDocument();
    expect(within(panel).queryByText('Leadership')).not.toBeInTheDocument();
  });

  it('shows only the profile rows that exist', () => {
    const { panel } = renderPanel({
      profile: {
        leader_name: 'Jane Mayor',
        leader_title: 'Primar',
        address_raw: null,
        address_locality: null,
        official_email: 'contact@example.ro',
        phone_primary: null,
        website_url: 'https://example.ro',
      } as unknown as PanelProps['profile'],
    });

    const profile = within(panel).getByTestId('map-entity-profile');
    expect(within(profile).getAllByRole('term').map((term) => term.textContent)).toEqual(['Leadership', 'Official email', 'Official website']);
    expect(within(profile).getByText('Primar · Jane Mayor')).toBeInTheDocument();
    const email = within(profile).getByRole('link', { name: 'contact@example.ro' });
    expect(email).toHaveAttribute('href', 'mailto:contact@example.ro');
    const website = within(profile).getByRole('link', { name: 'https://example.ro (opens in a new tab)' });
    expect(website).toHaveAttribute('target', '_blank');
    // 44 px to touch on a phone.
    expect(email).toHaveClass('max-md:min-h-11');
    expect(website).toHaveClass('max-md:min-h-11');
    // A long address still wraps inside the row at 360 px (the 44 px box is a flex box).
    expect(email).toHaveClass('max-md:wrap-anywhere');
    expect(website).toHaveClass('max-md:wrap-anywhere');
  });

  it('says a series’ link opens in a new tab', () => {
    const { panel } = renderPanel({
      seriesRows: [
        {
          id: 'series_docs',
          isActive: true,
          label: 'Documents',
          value: '2',
          payload: { type: 'link', value: { url: 'https://example.com/report', label: 'Open report' } },
        },
      ],
    });

    const link = within(panel).getByRole('link', { name: /^Open report.*\(opens in a new tab\)$/ });
    expect(link).toHaveAttribute('target', '_blank');
  });

  it('closes on a pointer-down outside it, but not on the map, where the map’s click decides', () => {
    const map = document.createElement('div');
    map.setAttribute('data-map-interaction-root', 'true');
    const canvas = document.createElement('canvas');
    map.append(canvas);
    appendToPage(map);
    const { onClose } = renderPanel();

    fireEvent.pointerDown(canvas);
    expect(onClose).not.toHaveBeenCalled();

    fireEvent.pointerDown(document.body);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('stays open for a pointer-down inside it or inside a menu opened from it', () => {
    const popper = document.createElement('div');
    popper.setAttribute('data-radix-popper-content-wrapper', '');
    const menuItem = document.createElement('button');
    popper.append(menuItem);
    appendToPage(popper);
    const { onClose, panel } = renderPanel();

    fireEvent.pointerDown(within(panel).getByText('8.15k inhabitants'));
    fireEvent.pointerDown(menuItem);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('replaces the name and values for another UAT without closing', () => {
    const { onClose, panel, rerenderWith } = renderPanel();

    rerenderWith({
      selection: { countyName: 'Alt county', entityCui: '876543', sirutaCode: '2002', title: 'Second UAT', uatName: 'Second UAT' },
      seriesRows: [{ id: 'series_population', isActive: true, label: 'Population', value: '1.1k inhabitants' }],
    });

    const replaced = screen.getByTestId('map-entity-details-panel');
    expect(replaced).toBe(panel);
    expect(within(replaced).getByRole('heading', { level: 2, name: /^Second UAT/ })).toBeInTheDocument();
    expect(within(replaced).getByTestId('map-entity-main-value')).toHaveTextContent('1.1k inhabitants');
    expect(within(replaced).queryByText('Comuna Axintele')).not.toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('closes on Esc, but leaves an open dialog’s Esc to the dialog', () => {
    const { onClose } = renderPanel();

    const dialog = document.createElement('div');
    dialog.setAttribute('role', 'dialog');
    dialog.setAttribute('data-state', 'open');
    appendToPage(dialog);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).not.toHaveBeenCalled();
    dialog.remove();

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('closes on Esc while a non-modal dialog (the consent card) is on the page', () => {
    const { onClose } = renderPanel();
    const consentCard = document.createElement('section');
    consentCard.setAttribute('role', 'dialog');
    consentCard.setAttribute('aria-modal', 'false');
    appendToPage(consentCard);

    fireEvent.keyDown(document, { key: 'Escape' });

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('leaves Esc to an open menu', () => {
    const { onClose } = renderPanel();
    const menu = document.createElement('div');
    menu.setAttribute('role', 'menu');
    menu.setAttribute('data-state', 'open');
    appendToPage(menu);

    fireEvent.keyDown(document, { key: 'Escape' });

    expect(onClose).not.toHaveBeenCalled();
  });

  it('closes from ✕', async () => {
    const user = userEvent.setup();
    const { onClose, panel } = renderPanel();

    await user.click(within(panel).getByRole('button', { name: 'Close details' }));

    expect(onClose).toHaveBeenCalled();
  });

  it('is a bottom sheet above the dock on phones and a 360 px column on wide screens', () => {
    const { panel } = renderPanel();

    expect(panel).toHaveClass('fixed', 'inset-x-0', 'bottom-[calc(env(safe-area-inset-bottom)_+_4.5rem)]', 'max-h-[70dvh]', 'md:bottom-0');
    expect(panel).toHaveClass('lg:absolute', 'lg:right-0', 'lg:w-[360px]', 'lg:inset-y-0');
  });

  it('gives the group’s value under the place’s, and the group in plain words', () => {
    const { panel } = renderPanel({ groupContext: GROUP_CONTEXT });

    expect(within(panel).getByTestId('map-entity-main-value')).toHaveTextContent('8.15k inhabitants');
    expect(within(panel).getByText('Group “Puiesti cluster”:')).toBeInTheDocument();
    expect(within(panel).getByText('31.2k inhabitants')).toBeInTheDocument();
    expect(within(panel).getByText('In the group “Puiesti cluster”')).toBeInTheDocument();
    expect(within(panel).getByText('Metro areas · Axintele, Balaciu')).toBeInTheDocument();
  });

  it('expands the group to its value first and its places by value', async () => {
    const user = userEvent.setup();
    const { panel } = renderPanel({ groupContext: GROUP_CONTEXT });

    const showMore = within(panel).getByRole('button', { name: 'Show more' });
    // 44 px to touch on a phone.
    expect(showMore).toHaveClass('max-md:min-h-11');
    await user.click(showMore);

    const list = within(panel).getAllByRole('term').map((term) => term.textContent);
    expect(list).toEqual(['Puiesti clusterGroup value', 'Balaciu', 'AxinteleSelected UAT']);
    expect(within(panel).getByRole('button', { name: 'Show less' })).toBeInTheDocument();
  });

  it('keeps a group value the filters leave out, marked', async () => {
    const user = userEvent.setup();
    const { panel } = renderPanel({
      groupContext: {
        ...GROUP_CONTEXT,
        groupSeriesRows: [
          { id: 'series_1', isActive: true, label: 'Population', value: 'Filtered out', unfilteredValue: '31.2k inhabitants', isFilteredOut: true },
        ],
      },
    });

    expect(within(panel).getByText('31.2k inhabitants · Filtered out')).toBeInTheDocument();

    await user.click(within(panel).getByRole('button', { name: 'Show more' }));

    expect(within(panel).getByText('Group value · Filtered out')).toBeInTheDocument();
    expect(within(panel).getByText('12k inhabitants')).toBeInTheDocument();
  });
});
