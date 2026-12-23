import { useState, useMemo, useEffect, useCallback, useId } from "react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { useDebouncedValue } from "@/lib/hooks/useDebouncedValue";
import { searchEntities } from "@/lib/api/entities";
import { EntitySearchNode } from "@/schemas/entities";
import { Analytics } from "@/lib/analytics";
import {
    buildEntitySelectionPath,
    type EntitySelectionBehavior,
} from "@/lib/entity-navigation";

/** A search asked in place of the shared one. Its key keeps the two apart in the cache. */
export interface EntitySearchSource {
    readonly key: string;
    readonly search: (term: string, limit: number, signal?: AbortSignal) => Promise<EntitySearchNode[]>;
}

interface UseEntitySearchProps {
    debounceMs?: number;
    onSelect?: (entity: EntitySearchNode) => void;
    openNotificationModal?: boolean;
    selectionBehavior?: EntitySelectionBehavior;
    /** What the reader typed before the input arrived (the deferred dialog's placeholder field). */
    initialTerm?: string;
    entitySearchFilter?: {
        isUat?: boolean;
        excludeCounty?: boolean;
    };
    /** Absent: the shared search. */
    source?: EntitySearchSource;
}

export function useEntitySearch({
    debounceMs = 500,
    onSelect,
    openNotificationModal = false,
    selectionBehavior = 'navigate-to-entity',
    entitySearchFilter,
    initialTerm = "",
    source,
}: UseEntitySearchProps = {}) {
    const navigate = useNavigate();
    const currentSearch = useSearch({ strict: false }) as Record<string, unknown>;
    const [searchTerm, setSearchTerm] = useState(initialTerm);
    const [isDropdownOpen, setDropdownOpen] = useState(false);
    const [activeIndex, setActiveIndex] = useState(-1);

    const debouncedSearchTerm = useDebouncedValue(searchTerm, debounceMs);
    const normalizedSearchTerm = useMemo(
        () => debouncedSearchTerm.trim(),
        [debouncedSearchTerm],
    );

    // Track meaningful searches (>= 3 chars) after debounce
    const lastSearchPayload = useMemo(() => ({ q: normalizedSearchTerm }), [normalizedSearchTerm]);

    const {
        data: results = [],
        isLoading,
        isError,
    } = useQuery<EntitySearchNode[], Error>({
        queryKey: ["entitySearch", normalizedSearchTerm, entitySearchFilter?.isUat, entitySearchFilter?.excludeCounty, ...(source ? [source.key] : [])],
        // Only a source reads the signal: reading it makes the query client cancel a search nobody waits for.
        queryFn: source
            ? ({ signal }) => source.search(normalizedSearchTerm, 8, signal)
            : () => searchEntities(normalizedSearchTerm, 8, entitySearchFilter),
        enabled: normalizedSearchTerm.length > 2,
        staleTime: 1000 * 60 * 5,
        gcTime: 1000 * 60 * 30,
    });

    useEffect(() => {
        const q = lastSearchPayload.q;
        if (!q || q.length < 3) return;
        Analytics.capture(Analytics.EVENTS.EntitySearchPerformed, {
            query_len: q.length,
            results_count: results?.length ?? 0,
            has_results: (results?.length ?? 0) > 0,
        });
    }, [lastSearchPayload, results]);

    // Reset active index when results change
    useEffect(() => {
        setActiveIndex(-1);
    }, [results]);

    const openDropdown = useCallback(() => setDropdownOpen(true), []);
    const closeDropdown = useCallback(() => {
        setDropdownOpen(false);
        setActiveIndex(-1);
    }, []);

    const handleClearSearch = useCallback(() => {
        setSearchTerm("");
        closeDropdown();
    }, [closeDropdown]);

    const handleSelection = useCallback((index: number, options?: { skipNavigate?: boolean }) => {
        if (results?.[index]) {
            const selectedEntity = results[index];
            // TEL-001 (owner, 11 December 2026): a pick sends no code.
            Analytics.capture(Analytics.EVENTS.EntitySearchSelected);
            const shouldNavigate =
                selectionBehavior !== 'callback-only' && !options?.skipNavigate;

            // Navigate programmatically unless explicitly skipped (e.g., Cmd/Ctrl+Click opens new tab)
            if (shouldNavigate) {
                const destination = buildEntitySelectionPath({
                    cui: selectedEntity.cui,
                    entityType: selectedEntity.entity_type,
                    isUat: selectedEntity.is_uat,
                }, selectionBehavior);
                const nextSearch = openNotificationModal
                    ? {
                        ...currentSearch,
                        notificationModal: 'open' as const,
                    }
                    : currentSearch;

                if (openNotificationModal) {
                    navigate({
                        to: '/entities/$cui',
                        params: { cui: selectedEntity.cui },
                        search: nextSearch as never,
                    } as never);
                } else {
                    navigate({
                        to: destination as '/',
                        search: nextSearch as never,
                    });
                }
            }
            handleClearSearch();
            onSelect?.(selectedEntity);
        }
    }, [results, selectionBehavior, navigate, handleClearSearch, onSelect, openNotificationModal, currentSearch]);

    const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
        if (!isDropdownOpen || results.length === 0) return;

        switch (e.key) {
            case "ArrowDown":
                e.preventDefault();
                setActiveIndex((prevIndex) => (prevIndex + 1) % results.length);
                break;
            case "ArrowUp":
                e.preventDefault();
                setActiveIndex((prevIndex) => (prevIndex - 1 + results.length) % results.length);
                break;
            case "Enter":
                e.preventDefault();
                // Until the new term is asked, the results on the screen still answer the one before. A source's results go into a
                // list, where a wrong one is easily missed: there Enter waits for its own. The shared search takes them, as always.
                if (source && searchTerm.trim() !== normalizedSearchTerm) return;
                if (activeIndex !== -1) {
                    handleSelection(activeIndex);
                } else {
                    handleSelection(0);
                }
                break;
            case "Escape":
                e.preventDefault();
                handleClearSearch();
                break;
        }
    }, [isDropdownOpen, results, activeIndex, handleSelection, handleClearSearch, source, searchTerm, normalizedSearchTerm]);

    // Generate SSR-stable IDs for ARIA attributes.
    const reactId = useId();
    const entitySearchId = useMemo(
        () => `entity-search-${reactId.replace(/:/g, "")}`,
        [reactId],
    );

    return {
        searchTerm,
        setSearchTerm,
        results,
        isLoading,
        isError,
        isDropdownOpen,
        openDropdown,
        closeDropdown,
        activeIndex,
        handleClearSearch,
        handleSelection,
        handleKeyDown,
        debouncedSearchTerm,
        id: entitySearchId,
    };
}
