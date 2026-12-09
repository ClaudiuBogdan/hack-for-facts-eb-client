import { compareMapDecimals } from '@/lib/map-series/decimal';
import { lazy, Suspense, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Link } from '@tanstack/react-router';
import { t } from '@lingui/core/macro';
import { ExternalLink, X } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import type { AdvancedMapDatasetJsonItem } from '@/features/advanced-map-datasets/types';
import { IconAction } from '@/features/maps-hub/components/maps-parts';
import { useMapsLangSearch } from '@/features/maps-hub/navigation/maps-search';
import type { EntityProfileData } from '@/lib/api/entities';
import { cn } from '@/lib/utils';

// A Markdown payload's renderer (react-markdown, remark-gfm: 48 KB zstd) loads
// when one is shown, not with every map page.
const MapAnalyticsPayloadMarkdown = lazy(() =>
  import('@/features/advanced-map-analytics/components/map-analytics-payload-markdown').then((module) => ({
    default: module.MapAnalyticsPayloadMarkdown,
  })),
);

export interface MapAnalyticsEntityDetailsSelection {
  readonly countyName?: string;
  readonly entityCui?: string;
  readonly sirutaCode: string;
  readonly title: string;
  readonly uatName: string;
}

export interface MapAnalyticsEntitySeriesRow {
  readonly id: string;
  readonly isFilteredOut?: boolean;
  readonly isActive: boolean;
  readonly label: string;
  readonly payload?: AdvancedMapDatasetJsonItem | null;
  readonly unfilteredValue?: string;
  readonly value: string;
}

export interface MapAnalyticsEntityGroupContext {
  readonly groupLabel: string;
  readonly groupSeriesRows: readonly MapAnalyticsEntitySeriesRow[];
  readonly memberCount: number;
  readonly memberPreviewLabels?: readonly string[];
  readonly memberRows?: readonly MapAnalyticsEntityGroupMemberRow[];
  readonly primaryUatName?: string;
  readonly selectedUatName: string;
  readonly uatSeriesRows: readonly MapAnalyticsEntitySeriesRow[];
  readonly workspaceLabel: string;
}

export interface MapAnalyticsEntityGroupMemberRow {
  readonly label: string;
  readonly sirutaCode: string;
  readonly value?: string;
  readonly formattedValue: string;
  readonly isSelected: boolean;
}

interface MapAnalyticsEntityDetailsPanelProps {
  readonly isProfileLoading: boolean;
  readonly onClose: () => void;
  readonly groupContext?: MapAnalyticsEntityGroupContext;
  readonly profile: EntityProfileData | null | undefined;
  readonly profileErrorMessage?: string;
  readonly selection: MapAnalyticsEntityDetailsSelection;
  readonly seriesRows: readonly MapAnalyticsEntitySeriesRow[];
}

/**
 * Not „outside” the panel: the map (a click there selects another UAT, or closes the panel when it finds none: the
 * map's own click decides), and the menus, popovers and dialogs that open over the page.
 */
const NOT_OUTSIDE_SELECTOR = [
  '[data-map-interaction-root="true"]',
  '[data-radix-popper-content-wrapper]',
  '[role="dialog"]',
  '[role="alertdialog"]',
].join(', ');

/** The layers that own Esc while open: Radix's dialogs and menus, and alert dialogs. */
const OPEN_LAYER_SELECTOR = '[role="dialog"][data-state="open"], [role="alertdialog"], [role="menu"][data-state="open"]';

/** 44 px to touch below 768 px (the site's rule), the text's own height from there; a long address still wraps. */
const TOUCH_LINK = 'max-md:inline-flex max-md:min-h-11 max-md:items-center max-md:wrap-anywhere';

/**
 * The place details (iteration 10): the value first — the place's name and county, the active series large with its
 * group's value under it, the other series one line each, the group in plain words, the profile only when there is
 * one, and the identifiers in one quiet line. Wide screens: a 360 px column on the map's right; below `lg` a sheet from
 * the bottom, above the phone's dock. A pointer-down outside it, ✕ and Esc close it.
 */
export function MapAnalyticsEntityDetailsPanel({
  isProfileLoading,
  onClose,
  groupContext,
  profile,
  profileErrorMessage,
  selection,
  seriesRows,
}: Readonly<MapAnalyticsEntityDetailsPanelProps>) {
  // The UAT's page, only with a CUI, in the reader's language (a new tab: an unsaved map stays open here).
  const cui = selection.entityCui;
  const lang = useMapsLangSearch();
  const panelRef = useRef<HTMLElement | null>(null);
  const nameId = useId();
  const [isGroupContextExpanded, setIsGroupContextExpanded] = useState(false);
  const leadership = [profile?.leader_title, profile?.leader_name].filter(Boolean).join(' · ');
  const address = profile?.address_raw || profile?.address_locality || '';
  const hasProfileDetails = Boolean(
    leadership || address || profile?.official_email || profile?.phone_primary || profile?.website_url
  );
  const displayedSeriesRows = groupContext?.uatSeriesRows ?? seriesRows;
  const mainRow = displayedSeriesRows.find((row) => row.isActive) ?? displayedSeriesRows[0];
  const otherRows = displayedSeriesRows.filter((row) => row !== mainRow);
  const groupMainRow = mainRow ? groupContext?.groupSeriesRows.find((row) => row.id === mainRow.id) : undefined;

  useEffect(() => {
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Element) || panelRef.current?.contains(target) || target.closest(NOT_OUTSIDE_SELECTOR)) {
        return;
      }
      onClose();
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      // An open modal dialog or menu takes its own Esc; a non-modal card (the consent card) does not.
      if (event.key !== 'Escape' || event.defaultPrevented || document.querySelector(OPEN_LAYER_SELECTOR)) {
        return;
      }
      onClose();
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose]);

  useEffect(() => {
    setIsGroupContextExpanded(false);
  }, [groupContext?.groupLabel, groupContext?.workspaceLabel, selection.sirutaCode]);

  return (
    <section
      ref={panelRef}
      aria-labelledby={nameId}
      data-testid="map-entity-details-panel"
      className={cn(
        'fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)_+_4.5rem)] z-40 flex max-h-[70dvh] flex-col rounded-t-xl border-t bg-background text-left text-sm text-foreground shadow-lg md:bottom-0',
        'lg:absolute lg:inset-y-0 lg:right-0 lg:left-auto lg:max-h-none lg:w-[360px] lg:rounded-none lg:border-t-0 lg:border-l lg:shadow-sm'
      )}
    >
      <header className="flex items-start gap-2 border-b px-5 pt-4 pb-3">
        <div className="min-w-0 flex-1">
          <h2 className="text-lg leading-tight font-semibold">
            {cui ? (
              // The UAT's page, from its name (owner, 9 Dec).
              <Link
                to="/entities/$cui"
                params={{ cui }}
                search={lang}
                target="_blank"
                rel="noopener noreferrer"
                className="group/name inline-flex items-baseline gap-1.5 rounded-sm underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                <span id={nameId}>{selection.title}</span>
                <ExternalLink className="size-3.5 shrink-0 self-center text-muted-foreground group-hover/name:text-foreground" aria-hidden="true" />
                {' '}
                <span className="sr-only">{t`(opens in a new tab)`}</span>
              </Link>
            ) : (
              <span id={nameId}>{selection.title}</span>
            )}
          </h2>
          {selection.countyName ? <p className="mt-0.5 text-sm text-muted-foreground">{selection.countyName}</p> : null}
        </div>
        <IconAction label={t`Close details`} tooltip={t`Close`} className="-mt-1 -mr-2" onClick={onClose}>
          <X className="size-4" aria-hidden="true" />
        </IconAction>
      </header>

      <div className="grid flex-1 content-start gap-5 overflow-y-auto px-5 py-4 text-left">
        {mainRow ? (
          <div>
            <p className="text-sm text-muted-foreground">{mainRow.label}</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums" data-testid="map-entity-main-value">
              {mainRow.value}
            </p>
            {groupContext && groupMainRow ? (
              <GroupValueLine groupLabel={groupContext.groupLabel} row={groupMainRow} />
            ) : null}
            {mainRow.payload ? (
              <div className="mt-3">
                <MapAnalyticsPayloadRenderer payload={mainRow.payload} />
              </div>
            ) : null}
          </div>
        ) : null}

        {otherRows.length > 0 ? (
          <dl className="grid gap-2 border-t pt-4 text-sm">
            {otherRows.map((row) => (
              <div key={row.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-4">
                <dt className="text-muted-foreground">{row.label}</dt>
                <dd className="text-right tabular-nums">{row.value}</dd>
                {row.payload ? (
                  <dd className="col-span-2 mt-2">
                    <MapAnalyticsPayloadRenderer payload={row.payload} />
                  </dd>
                ) : null}
              </div>
            ))}
          </dl>
        ) : null}

        {groupContext ? (
          <GroupSection
            groupContext={groupContext}
            isExpanded={isGroupContextExpanded}
            onToggle={() => setIsGroupContextExpanded((current) => !current)}
          />
        ) : null}

        {isProfileLoading ? (
          <div className="grid gap-2 border-t pt-4" aria-hidden="true">
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-4 w-1/2" />
          </div>
        ) : profileErrorMessage ? (
          <p className="border-t pt-4 text-sm text-muted-foreground">{profileErrorMessage}</p>
        ) : hasProfileDetails ? (
          <dl className="grid gap-2 border-t pt-4 text-sm" data-testid="map-entity-profile">
            {leadership ? <ProfileRow label={t`Leadership`} value={leadership} /> : null}
            {address ? <ProfileRow label={t`Address`} value={address} /> : null}
            {profile?.official_email ? (
              <ProfileRow label={t`Official email`} value={profile.official_email} href={`mailto:${profile.official_email}`} />
            ) : null}
            {profile?.phone_primary ? (
              <ProfileRow label={t`Phone`} value={profile.phone_primary} href={`tel:${profile.phone_primary}`} />
            ) : null}
            {profile?.website_url ? (
              <ProfileRow
                label={t`Official website`}
                value={profile.website_url}
                href={isSafeHttpUrl(profile.website_url) ? profile.website_url : undefined}
              />
            ) : null}
          </dl>
        ) : null}

        <p className="text-xs text-muted-foreground tabular-nums" data-testid="map-entity-identifiers">
          {t`SIRUTA`} {selection.sirutaCode}
          {selection.entityCui ? ` · ${t`CUI`} ${selection.entityCui}` : null}
        </p>
      </div>

      {cui ? (
        // From md the site's feedback button sits over the page's bottom right (fixed, bottom-6, 40 px): the button stays above it.
        <footer className="border-t px-5 py-3 md:pb-[4.5rem]">
          <Button asChild variant="outline" className="h-11 w-full sm:h-9">
            <Link to="/entities/$cui" params={{ cui }} search={lang} target="_blank" rel="noopener noreferrer">
              {t`Open the UAT page`}
              {' '}
              <span className="sr-only">{t`(opens in a new tab)`}</span>
            </Link>
          </Button>
        </footer>
      ) : null}
    </section>
  );
}

/** „Grupul „{group}": {value}” under the place's value; a value the filters leave out still shows, marked. */
function GroupValueLine({ groupLabel, row }: Readonly<{ groupLabel: string; row: MapAnalyticsEntitySeriesRow }>) {
  const value = row.isFilteredOut && row.unfilteredValue ? `${row.unfilteredValue} · ${t`Filtered out`}` : row.value;
  return (
    <p className="mt-1 text-sm text-muted-foreground">
      {t`Group “${groupLabel}”:`} <span className="text-foreground tabular-nums">{value}</span>
    </p>
  );
}

function GroupSection({
  groupContext,
  isExpanded,
  onToggle,
}: Readonly<{ groupContext: MapAnalyticsEntityGroupContext; isExpanded: boolean; onToggle: () => void }>) {
  const title = groupContext.groupLabel;
  const members = isExpanded ? [] : (groupContext.memberPreviewLabels ?? []);
  return (
    <div className="border-t pt-4 text-sm">
      <p className="font-medium">{t`In the group “${title}”`}</p>
      <p className="mt-0.5 text-muted-foreground">
        {[groupContext.workspaceLabel, members.join(', ')].filter(Boolean).join(' · ')}
      </p>
      {groupContext.memberRows && groupContext.memberRows.length > 0 ? (
        <>
          <Button type="button" variant="link" className="mt-1 h-auto px-0 text-sm font-normal max-md:min-h-11" onClick={onToggle}>
            {isExpanded ? t`Show less` : t`Show more`}
          </Button>
          {isExpanded ? <GroupMemberValuesList groupContext={groupContext} /> : null}
        </>
      ) : null}
    </div>
  );
}

function GroupMemberValuesList({
  groupContext,
}: Readonly<{
  groupContext: MapAnalyticsEntityGroupContext;
}>) {
  const activeGroupRow =
    groupContext.groupSeriesRows.find((row) => row.isActive) ?? groupContext.groupSeriesRows[0];
  const sortedMemberRows = useMemo(() => {
    return [...(groupContext.memberRows ?? [])].sort((left, right) => {
      if (left.value === undefined && right.value === undefined) {
        return left.label.localeCompare(right.label);
      }
      if (left.value === undefined) {
        return 1;
      }
      if (right.value === undefined) {
        return -1;
      }
      return compareMapDecimals(right.value, left.value);
    });
  }, [groupContext.memberRows]);

  return (
    <dl className="mt-2 grid gap-1">
      {activeGroupRow ? (
        <GroupMemberValueRow
          label={groupContext.groupLabel}
          sublabel={activeGroupRow.isFilteredOut ? t`Group value · Filtered out` : t`Group value`}
          value={activeGroupRow.unfilteredValue ?? activeGroupRow.value}
          emphasized
        />
      ) : null}
      {sortedMemberRows.map((row) => (
        <GroupMemberValueRow
          key={row.sirutaCode}
          label={row.label}
          sublabel={row.isSelected ? t`Selected UAT` : undefined}
          value={row.formattedValue}
          emphasized={row.isSelected}
        />
      ))}
    </dl>
  );
}

function GroupMemberValueRow({
  emphasized = false,
  label,
  sublabel,
  value,
}: Readonly<{
  emphasized?: boolean;
  label: string;
  sublabel?: string;
  value: string;
}>) {
  return (
    <div className={cn('flex items-baseline justify-between gap-4 rounded-md px-2 py-1.5', emphasized && 'bg-muted')}>
      <dt className="min-w-0">
        <span className={cn('block truncate', emphasized && 'font-medium')}>{label}</span>
        {sublabel ? <span className="block text-xs text-muted-foreground">{sublabel}</span> : null}
      </dt>
      <dd className="shrink-0 text-right tabular-nums">{value}</dd>
    </div>
  );
}

function ProfileRow({ href, label, value }: Readonly<{ href?: string; label: string; value: string }>) {
  const isExternal = typeof href === 'string' && href.startsWith('http');
  return (
    <div className="flex items-baseline justify-between gap-4">
      <dt className="shrink-0 text-muted-foreground">{label}</dt>
      <dd className="min-w-0 text-right break-words">
        {href ? (
          <a
            href={href}
            target={isExternal ? '_blank' : undefined}
            rel={isExternal ? 'noopener noreferrer' : undefined}
            className={cn('underline underline-offset-4', TOUCH_LINK)}
          >
            {value}
            {isExternal ? (
              <>
                {' '}
                <span className="sr-only">{t`(opens in a new tab)`}</span>
              </>
            ) : null}
          </a>
        ) : (
          value
        )}
      </dd>
    </div>
  );
}

function MapAnalyticsPayloadRenderer({
  payload,
}: Readonly<{
  payload: AdvancedMapDatasetJsonItem;
}>) {
  if (payload.type === 'text') {
    return (
      <div data-testid="map-entity-series-payload-text" className="rounded-md border bg-muted/40 px-3 py-2">
        <p className="text-sm leading-6 break-words whitespace-pre-wrap">{payload.value.text}</p>
      </div>
    );
  }

  if (payload.type === 'markdown') {
    return (
      <div data-testid="map-entity-series-payload-markdown" className="rounded-md border bg-muted/40 px-3 py-2">
        <div className="text-sm leading-6 break-words">
          <Suspense fallback={<Skeleton className="h-12 w-full" />}>
            <MapAnalyticsPayloadMarkdown markdown={payload.value.markdown} />
          </Suspense>
        </div>
      </div>
    );
  }

  const safeHref = isSafeHttpUrl(payload.value.url) ? payload.value.url : undefined;
  const linkLabel = payload.value.label?.trim() || getPayloadLinkFallbackLabel(payload.value.url);

  if (!safeHref) {
    return (
      <div data-testid="map-entity-series-payload-link" className="rounded-md border bg-muted/40 px-3 py-2">
        <p className="text-sm font-medium break-words">{linkLabel}</p>
      </div>
    );
  }

  return (
    <a
      data-testid="map-entity-series-payload-link"
      href={safeHref}
      target="_blank"
      rel="noopener noreferrer"
      className="group flex items-start justify-between gap-3 rounded-md border px-3 py-2 transition-colors hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
    >
      <div className="min-w-0">
        <div className="text-sm font-medium break-words">{linkLabel}</div>
        {linkLabel !== payload.value.url ? (
          <div className="mt-1 text-xs break-all text-muted-foreground">{payload.value.url}</div>
        ) : null}
      </div>
      <ExternalLink className="mt-0.5 size-4 shrink-0 text-muted-foreground group-hover:text-foreground" aria-hidden="true" />{' '}
      <span className="sr-only">{t`(opens in a new tab)`}</span>
    </a>
  );
}

function getPayloadLinkFallbackLabel(url: string): string {
  const trimmedUrl = url.trim();

  try {
    return new URL(trimmedUrl).host || trimmedUrl;
  } catch {
    return trimmedUrl;
  }
}

function isSafeHttpUrl(value: string): boolean {
  return /^https?:\/\//i.test(value.trim());
}
