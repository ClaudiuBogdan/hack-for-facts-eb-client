import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ReactNode } from 'react'
import { ChallengeEntityAnalysisHeader } from './challenge-entity-analysis-header'

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to, className }: { children: ReactNode; to: string; className?: string }) => <a href={to} className={className}>{children}</a>,
}))

vi.mock('@/components/ui/ResponsivePopover', () => ({
  ResponsivePopover: ({
    trigger,
    content,
    open,
    onOpenChange,
  }: any) => (
    <div>
      <div onClick={() => onOpenChange?.(!open)}>{trigger}</div>
      {open ? <div data-testid="responsive-popover-content">{content}</div> : null}
    </div>
  ),
}))

vi.mock('@/features/notifications/components/EntityNotificationBell', () => ({
  EntityNotificationBell: ({ triggerClassName }: { readonly triggerClassName?: string }) => (
    <button
      type="button"
      aria-label="Manage notifications"
      data-testid="entity-notification-bell"
      className={triggerClassName}
    />
  ),
}))

vi.mock('./challenge-entity-latest-report-line', () => ({
  ChallengeEntityLatestReportLine: (props: { readonly entityCui: string; readonly reportType?: string; readonly mainCreditorCui?: string; readonly locale: string }) => (
    <div data-testid="latest-report-line" data-entity={props.entityCui} data-report-type={props.reportType ?? ''} data-main-creditor={props.mainCreditorCui ?? ''} data-locale={props.locale} />
  ),
}))

const entity = {
  cui: '4305857',
  name: 'Primăria Sibiu',
  is_uat: true,
  uat: {
    name: 'Sibiu',
    county_name: 'Județul Sibiu',
    population: 134309,
  },
}

function renderHeader(
  languageQuery?: 'ro' | 'en',
  reportControlsLabel = '2025',
  headerEntity: typeof entity = entity,
) {
  return render(
    <ChallengeEntityAnalysisHeader
      entity={headerEntity}
      reportType="PRINCIPAL_AGGREGATED"
      mainCreditorCui="4305857"
      reportControlsLabel={reportControlsLabel}
      renderReportControls={() => (
        <div data-testid="challenge-entity-report-controls">
          {languageQuery === 'en' ? 'Report controls' : 'Filtre raportare'}
        </div>
      )}
      activeView="main-info"
      availableViews={[
        { id: 'main-info', label: languageQuery === 'en' ? 'Budget Execution' : 'Execuții Bugetare' },
        { id: 'contracts', label: languageQuery === 'en' ? 'Contracts' : 'Contracte' },
        { id: 'commitments', label: languageQuery === 'en' ? 'Commitments' : 'Angajamente' },
        { id: 'ins', label: 'INS' },
      ]}
      onViewChange={vi.fn()}
      showInflationBadge
      languageQuery={languageQuery}
    />,
  )
}

function setScrollPosition(nextY: number) {
  Object.defineProperty(window, 'pageYOffset', {
    configurable: true,
    writable: true,
    value: nextY,
  })
  Object.defineProperty(window, 'scrollY', {
    configurable: true,
    writable: true,
    value: nextY,
  })
  Object.defineProperty(document.documentElement, 'scrollTop', {
    configurable: true,
    writable: true,
    value: nextY,
  })
  fireEvent.scroll(window)
}

describe('ChallengeEntityAnalysisHeader', () => {
  beforeEach(() => {
    Object.defineProperty(window, 'scrollTo', {
      configurable: true,
      writable: true,
      value: vi.fn(),
    })
    Object.defineProperty(window, 'pageYOffset', {
      configurable: true,
      writable: true,
      value: 0,
    })
    Object.defineProperty(window, 'scrollY', {
      configurable: true,
      writable: true,
      value: 0,
    })
    Object.defineProperty(document.documentElement, 'scrollTop', {
      configurable: true,
      writable: true,
      value: 0,
    })
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
      queueMicrotask(() => callback(0))
      return 1
    })
  })

  it('keeps the compact header hidden on initial render', () => {
    renderHeader()

    expect(
      screen.queryByTestId('challenge-entity-compact-header'),
    ).not.toBeInTheDocument()
    expect(screen.getByTestId('entity-notification-bell')).toBeInTheDocument()
  })

  it('keeps the compact header hidden below the show threshold', async () => {
    renderHeader()

    setScrollPosition(250)

    await waitFor(() =>
      expect(
        screen.queryByTestId('challenge-entity-compact-header'),
      ).not.toBeInTheDocument(),
    )
  })

  it('shows the compact header after scrolling down past the threshold', async () => {
    renderHeader()

    setScrollPosition(340)

    await waitFor(() => {
      expect(
        screen.getByTestId('challenge-entity-compact-header'),
      ).toBeInTheDocument()
    })

    const compactHeader = screen.getByTestId('challenge-entity-compact-header')
    await waitFor(() => {
      expect(compactHeader).toHaveAttribute('aria-hidden', 'false')
    })
    expect(
      within(compactHeader).getByRole('button', { name: 'Primăria Sibiu' }),
    ).toBeInTheDocument()
    expect(within(compactHeader).getAllByText('2025')).not.toHaveLength(0)
  })

  it('keeps the compact bar to one line: the name cut short, the year, no badges', async () => {
    const longName = 'DIRECTIA GENERALA DE ASISTENTA SOCIALA SI PROTECTIA COPILULUI SECTOR 1'
    renderHeader('ro', '2025', { ...entity, name: longName })

    setScrollPosition(340)

    const compactHeader = await screen.findByTestId('challenge-entity-compact-header')
    // The bar is in the page one animation frame before it is shown; until then it is aria-hidden, so its button has
    // no accessible name yet. Wait for it to be shown, as the sibling tests do (a CI race on dev ffc1d3785).
    await waitFor(() => {
      expect(compactHeader).toHaveAttribute('aria-hidden', 'false')
    })
    const nameButton = within(compactHeader).getByRole('button', { name: 'Directia Generala de Asistenta Sociala si Protectia Copilului Sector 1' })
    expect(nameButton).toHaveClass('truncate')
    expect(nameButton).toHaveAttribute('title', 'Directia Generala de Asistenta Sociala si Protectia Copilului Sector 1')
    expect(within(compactHeader).queryByText('Județul Sibiu')).not.toBeInTheDocument()
    expect(within(compactHeader).queryByText('134.309 inhabitants')).not.toBeInTheDocument()
  })

  it('shows the whole name in the hero type, never cut', () => {
    const longName = 'DIRECTIA GENERALA DE ASISTENTA SOCIALA SI PROTECTIA COPILULUI SECTOR 1'
    renderHeader('ro', '2025', { ...entity, name: longName })

    const heading = screen.getByRole('heading', { level: 1 })
    expect(heading).toHaveTextContent('Directia Generala de Asistenta Sociala si Protectia Copilului Sector 1')
    expect(heading).toHaveClass('font-extrabold', 'text-[2.25rem]', 'lg:text-5xl')
    expect(heading).not.toHaveClass('font-black')
    expect(heading.className).not.toMatch(/line-clamp/)
  })

  it('opens with the way home above the name: home, then the institutions list', () => {
    renderHeader('ro')

    const trail = screen.getByRole('navigation', { name: 'Ești aici' })
    expect(within(trail).getByRole('link', { name: 'Acasă' })).toHaveAttribute('href', '/')
    expect(within(trail).getByRole('link', { name: 'Instituții publice' })).toHaveAttribute('href', '/public-institutions')
    expect(trail.compareDocumentPosition(screen.getByRole('heading', { level: 1 })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('hangs the hero from the top of the page: no top corners, no top border', () => {
    renderHeader('ro')

    const hero = screen.getByRole('heading', { level: 1 }).closest('section')
    expect(hero).toHaveClass('rounded-t-none', 'border-t-0', '-mt-5', 'sm:-mt-8', 'lg:-mt-10')
  })

  it('says the month of the newest report under the name, for the report type and main creditor the page shows', () => {
    renderHeader('ro')

    const line = screen.getByTestId('latest-report-line')
    expect(line).toHaveAttribute('data-entity', '4305857')
    expect(line).toHaveAttribute('data-report-type', 'PRINCIPAL_AGGREGATED')
    expect(line).toHaveAttribute('data-main-creditor', '4305857')
    expect(line).toHaveAttribute('data-locale', 'ro')
  })

  it('renders the notification bell in the hero header only', async () => {
    renderHeader()

    expect(screen.getByTestId('entity-notification-bell')).toBeInTheDocument()

    setScrollPosition(340)

    const compactHeader = await screen.findByTestId(
      'challenge-entity-compact-header',
    )
    await waitFor(() => {
      expect(compactHeader).toHaveAttribute('aria-hidden', 'false')
    })

    expect(within(compactHeader).queryByTestId('entity-notification-bell')).not.toBeInTheDocument()
    expect(screen.getAllByTestId('entity-notification-bell')).toHaveLength(1)
  })

  it('hides the compact header again when scrolling up', async () => {
    renderHeader()

    setScrollPosition(360)
    await waitFor(() => {
      expect(
        screen.getByTestId('challenge-entity-compact-header'),
      ).toBeInTheDocument()
    })

    setScrollPosition(330)

    await waitFor(() => {
      expect(
        screen.getByTestId('challenge-entity-compact-header'),
      ).toHaveAttribute('aria-hidden', 'true')
    })
  })

  it('hides the compact header when returning near the top', async () => {
    renderHeader()

    setScrollPosition(360)
    await waitFor(() => {
      expect(
        screen.getByTestId('challenge-entity-compact-header'),
      ).toBeInTheDocument()
    })

    setScrollPosition(120)

    await waitFor(() => {
      expect(
        screen.getByTestId('challenge-entity-compact-header'),
      ).toHaveAttribute('aria-hidden', 'true')
    })
  })

  it('includes reduced-motion-safe transition classes', async () => {
    renderHeader()

    setScrollPosition(340)

    await waitFor(() => {
      expect(
        screen.getByTestId('challenge-entity-compact-header'),
      ).toBeInTheDocument()
    })

    expect(screen.getByTestId('challenge-entity-compact-header')).toHaveClass(
      'motion-reduce:translate-y-0',
      'motion-reduce:transition-opacity',
    )
  })

  it('scrolls to the top when the compact header name is clicked', async () => {
    renderHeader()

    setScrollPosition(340)

    const compactHeader = await screen.findByTestId(
      'challenge-entity-compact-header',
    )
    await waitFor(() => {
      expect(compactHeader).toHaveAttribute('aria-hidden', 'false')
    })

    fireEvent.click(
      within(compactHeader).getByRole('button', { name: 'Primăria Sibiu' }),
    )

    expect(window.scrollTo).toHaveBeenCalledWith({
      top: 0,
      behavior: 'smooth',
    })
  })

  it('stops click propagation from the compact header', async () => {
    const onParentClick = vi.fn()

    render(
      <div onClick={onParentClick}>
        <ChallengeEntityAnalysisHeader
          entity={entity}
          reportControlsLabel="2025"
          renderReportControls={() => (
            <div data-testid="challenge-entity-report-controls">Filtre raportare</div>
          )}
          activeView="main-info"
          availableViews={[
            { id: 'main-info', label: 'Execuții Bugetare' },
            { id: 'contracts', label: 'Contracte' },
            { id: 'commitments', label: 'Angajamente' },
            { id: 'ins', label: 'INS' },
          ]}
          onViewChange={vi.fn()}
          showInflationBadge
        />
      </div>,
    )

    setScrollPosition(340)

    const compactHeader = await screen.findByTestId(
      'challenge-entity-compact-header',
    )
    await waitFor(() => {
      expect(compactHeader).toHaveAttribute('aria-hidden', 'false')
    })
    fireEvent.click(compactHeader)

    expect(onParentClick).not.toHaveBeenCalled()
  })

  it('omits the legacy entity chrome while keeping the report controls trigger', () => {
    renderHeader()

    expect(screen.queryByText('Primăria Mea')).not.toBeInTheDocument()
    expect(screen.queryByText('Municipiu')).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Copiază link' }),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole('link', { name: 'Schimbă Primăria' }),
    ).not.toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: / — Deschide filtrele de raportare$/ }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: / — Alege vizualizarea entității$/ }),
    ).toHaveTextContent('Execuții Bugetare')
  })

  it('localizes the remaining header copy in english', () => {
    renderHeader('en')

    expect(screen.getByText('134,309 inhabitants')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: / — Open reporting filters$/ })).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: / — Choose entity view$/ }),
    ).toHaveTextContent('Budget Execution')
    expect(screen.queryByText('My City Hall')).not.toBeInTheDocument()
    expect(screen.queryByText('Municipality')).not.toBeInTheDocument()
    expect(screen.queryByText('Change City Hall')).not.toBeInTheDocument()
  })

  it('does not show UAT population for non-UAT entities', () => {
    render(
      <ChallengeEntityAnalysisHeader
        entity={{
          cui: '4266669',
          name: 'Ministerul Muncii',
          is_uat: false,
          uat: {
            name: 'Municipiul București',
            county_name: 'Municipiul București',
            population: 224764,
          },
        }}
        reportControlsLabel="2025"
        renderReportControls={() => (
          <div data-testid="challenge-entity-report-controls">Filtre raportare</div>
        )}
        activeView="main-info"
        availableViews={[
          { id: 'main-info', label: 'Execuții Bugetare' },
        ]}
        onViewChange={vi.fn()}
      />,
    )

    expect(screen.getByText('Municipiul București')).toBeInTheDocument()
    expect(screen.queryByText('224.764 locuitori')).not.toBeInTheDocument()
  })

  it('removes hidden compact header controls from the interaction tree', async () => {
    renderHeader()

    setScrollPosition(360)

    const compactHeader = await screen.findByTestId(
      'challenge-entity-compact-header',
    )
    await waitFor(() => {
      expect(compactHeader).toHaveAttribute('aria-hidden', 'false')
    })

    setScrollPosition(330)

    await waitFor(() => {
      expect(compactHeader).toHaveAttribute('aria-hidden', 'true')
    })
    expect(compactHeader).toHaveAttribute('inert')
  })

  it('opens the entity menu and highlights the active view', () => {
    renderHeader()

    fireEvent.click(
      screen.getByRole('button', { name: / — Alege vizualizarea entității$/ }),
    )

    const menu = screen.getByTestId('challenge-entity-view-menu')
    expect(within(menu).getByText('Alege Vizualizarea')).toBeInTheDocument()
    expect(
      within(menu).getByRole('button', { name: 'Execuții Bugetare' }),
    ).toHaveAttribute('aria-pressed', 'true')
    expect(
      within(menu).getByRole('button', { name: 'Contracte' }),
    ).toHaveAttribute('aria-pressed', 'false')
  })

  it('calls onViewChange and closes the menu when a view is selected', () => {
    const onViewChange = vi.fn()

    render(
      <ChallengeEntityAnalysisHeader
        entity={entity}
        reportControlsLabel="2025"
        renderReportControls={() => (
          <div data-testid="challenge-entity-report-controls">Filtre raportare</div>
        )}
        activeView="main-info"
        availableViews={[
          { id: 'main-info', label: 'Execuții Bugetare' },
          { id: 'contracts', label: 'Contracte' },
          { id: 'commitments', label: 'Angajamente' },
          { id: 'ins', label: 'INS' },
        ]}
        onViewChange={onViewChange}
        showInflationBadge
      />,
    )

    fireEvent.click(
      screen.getByRole('button', { name: / — Alege vizualizarea entității$/ }),
    )
    fireEvent.click(screen.getByRole('button', { name: 'Contracte' }))

    expect(onViewChange).toHaveBeenCalledWith('contracts')
    expect(
      screen.queryByTestId('challenge-entity-view-menu'),
    ).not.toBeInTheDocument()
  })

  it('opens the report controls popover from the hero header', () => {
    renderHeader()

    fireEvent.click(
      screen.getByRole('button', { name: / — Deschide filtrele de raportare$/ }),
    )

    expect(
      screen.getByTestId('challenge-entity-report-controls'),
    ).toHaveTextContent('Filtre raportare')
  })

  it('renders the current period label in the trigger', () => {
    render(
      <ChallengeEntityAnalysisHeader
        entity={entity}
        reportControlsLabel="2025-Q2"
        renderReportControls={() => (
          <div data-testid="challenge-entity-report-controls">Filtre raportare</div>
        )}
        activeView="main-info"
        availableViews={[
          { id: 'main-info', label: 'Execuții Bugetare' },
        ]}
        onViewChange={vi.fn()}
      />,
    )

    expect(
      screen.getByRole('button', { name: / — Deschide filtrele de raportare$/ }),
    ).toHaveTextContent('2025-Q2')
  })

  it('shows report controls in the compact header', async () => {
    render(
      <ChallengeEntityAnalysisHeader
        entity={entity}
        reportControlsLabel="2024"
        renderReportControls={() => (
          <div data-testid="challenge-entity-report-controls">Filtre raportare</div>
        )}
        activeView="main-info"
        availableViews={[
          { id: 'main-info', label: 'Execuții Bugetare' },
        ]}
        onViewChange={vi.fn()}
      />,
    )

    setScrollPosition(340)

    const compactHeader = await screen.findByTestId(
      'challenge-entity-compact-header',
    )
    await waitFor(() => {
      expect(compactHeader).toHaveAttribute('aria-hidden', 'false')
    })

    fireEvent.click(
      within(compactHeader).getByRole('button', {
        name: / — Deschide filtrele de raportare$/,
      }),
    )

    expect(
      screen.getAllByTestId('challenge-entity-report-controls'),
    ).not.toHaveLength(0)
  })
})
