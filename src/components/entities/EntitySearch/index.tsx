import { useEffect, useRef, type ReactNode, type RefObject } from "react";
import { cn } from "@/lib/utils";
import { Search, X, Loader2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { useEntitySearch, type EntitySearchSource } from "./useEntitySearch";
import { SearchResultItem } from "./SearchResultItems";
import { EntitySearchNode } from "@/schemas/entities";
import { useHotkeys } from "react-hotkeys-hook";
import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useGuardedBlur } from "@/lib/hooks/useGuardedBlur";
import { useKeyboardRoom } from "@/lib/hooks/use-keyboard-room";
import type { EntitySelectionBehavior } from "@/lib/entity-navigation";

interface EntitySearchInputProps {
    className?: string;
    placeholder?: string;
    inputRef?: RefObject<HTMLInputElement | null>;
    onSelect?: (entity: EntitySearchNode) => void;
    selectionBehavior?: EntitySelectionBehavior;
    entitySearchFilter?: {
        isUat?: boolean;
        excludeCounty?: boolean;
    };
    /** A search asked in place of the shared one. */
    source?: EntitySearchSource;
    autoFocus?: boolean;
    /** When true, scroll the input into view (top) on focus. Useful for mobile UX. */
    scrollToTopOnFocus?: boolean;
    renderResultTrailing?: (entity: EntitySearchNode) => ReactNode;
    /** In place of the icon for opening a page, where a press on a result does something else. Decorative. */
    renderResultIcon?: (entity: EntitySearchNode) => ReactNode;
    /** Up to two lines for a long name in the results, where one line makes them look alike. */
    wrapResultNames?: boolean;
    /** What the reader typed before this input arrived. */
    initialTerm?: string;
    /** Where the reader's caret or selection was in it (the end of it if unknown). */
    initialSelection?: { readonly start: number; readonly end: number; readonly direction: 'forward' | 'backward' | 'none' };
}

export function EntitySearchInput({
    className,
    placeholder = t`Search entities by name or CUI...`,
    onSelect,
    selectionBehavior = 'navigate-to-entity',
    entitySearchFilter,
    source,
    autoFocus,
    scrollToTopOnFocus,
    renderResultTrailing,
    renderResultIcon,
    wrapResultNames,
    initialTerm,
    inputRef: suppliedInputRef,
    initialSelection,
}: EntitySearchInputProps) {
    const {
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
        id: searchId,
    } = useEntitySearch({ onSelect, selectionBehavior, entitySearchFilter, initialTerm, source });

    const { containerRef, onBlur } = useGuardedBlur<HTMLDivElement>(closeDropdown);
    const localInputRef = useRef<HTMLInputElement>(null);
    const inputRef = suppliedInputRef ?? localInputRef;
    // On a phone the keyboard does not shrink `65vh`: the list ends at the keyboard instead (`mt-3` is the gap).
    const { room } = useKeyboardRoom({ fieldRef: containerRef, pinToTop: scrollToTopOnFocus, gap: 12 });

    useHotkeys("mod+k", (e) => {
        e.preventDefault();
        inputRef.current?.focus();
    });

    const showDropdown = isDropdownOpen && debouncedSearchTerm.trim().length > 2;
    const activeDescendantId = activeIndex > -1 ? `${searchId}-result-${activeIndex}` : undefined;

    // Only the arrow keys make a result active; the focus stays in the field, so the browser scrolls to none by itself.
    useEffect(() => {
        if (activeDescendantId) document.getElementById(activeDescendantId)?.scrollIntoView({ block: "nearest" });
    }, [activeDescendantId]);

    // Text carried over from the deferred dialog's field: the reader's caret or
    // selection (else its end), restored once, whether or not focus comes here.
    const restoredSelection = useRef(false);
    useEffect(() => {
        const input = inputRef.current;
        if (!input) return;
        if (autoFocus) input.focus();
        if (restoredSelection.current || !initialTerm) return;
        restoredSelection.current = true;
        const { start, end, direction } = initialSelection ?? { start: input.value.length, end: input.value.length, direction: 'none' as const };
        input.setSelectionRange(start, end, direction);
        // The carried selection applies on mount only; `autoFocus` may change later.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [autoFocus]);

    return (
        <div
            ref={containerRef}
            className={cn("relative w-full max-w-3xl pt-8 mx-auto", className)}
            // When focus leaves the component, close the dropdown (guarded for iOS tap ordering)
            onFocus={() => {
                if (scrollToTopOnFocus) {
                    // Ensure the input is visible and near the top of the viewport on mobile
                    containerRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
                }
                openDropdown();
            }}
            onBlur={onBlur}
        >
            <div className="relative">
                <Search aria-hidden="true" className="absolute left-5 sm:left-7 top-1/2 h-6 w-6 sm:h-8 sm:w-8 -translate-y-1/2 text-slate-400 pointer-events-none" />
                <Input
                    ref={inputRef}
                    type="text"
                    value={searchTerm}
                    onChange={(e) => {
                        setSearchTerm(e.target.value);
                        openDropdown();
                    }}
                    onKeyDown={handleKeyDown}
                    onFocus={openDropdown}
                    placeholder={placeholder}
                    autoFocus={autoFocus}
                    // ARIA attributes for accessibility
                    role="combobox"
                    aria-label={placeholder}
                    aria-autocomplete="list"
                    aria-expanded={showDropdown}
                    aria-controls={`${searchId}-listbox`}
                    aria-activedescendant={activeDescendantId}
                    className={cn(
                        "w-full py-7 pl-14 pr-4 text-base bg-white dark:bg-slate-800 rounded-3xl placeholder:text-slate-400 shadow-sm hover:shadow-md focus:shadow-lg transition-shadow duration-300 border-slate-300 dark:border-slate-700 focus:border-slate-400 dark:focus:border-slate-600 focus-visible:ring-slate-400 dark:focus-visible:ring-slate-600 sm:px-20 md:text-xl",
                        searchTerm ? "pr-16 sm:pr-20" : undefined,
                    )}
                />
                {searchTerm && (
                    <button
                        type="button"
                        onClick={() => {
                            handleClearSearch();
                            inputRef.current?.focus();
                        }}
                        className="absolute right-7 top-1/2 -translate-y-1/2 p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 rounded-full hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400"
                        aria-label={t`Clear search`}
                    >
                        <X className="h-8 w-8" />
                    </button>
                )}
            </div>

            {showDropdown && (
                <div
                    className="absolute z-20 mt-3 w-full bg-white dark:bg-slate-800 border border-slate-400 dark:border-slate-700 shadow-2xl rounded-3xl max-h-[65vh] overflow-y-auto"
                    style={room !== null ? { maxHeight: room } : undefined}
                >
                    {isLoading ? (
                        <div className="p-6 flex items-center justify-center text-slate-500 dark:text-slate-400">
                            <Loader2 className="h-7 w-7 animate-spin mr-4" />
                            <span className="text-xl">{t`Se caută…`}</span>
                        </div>
                    ) : isError ? (
                        <div className="p-6 text-xl text-red-500 text-center">
                            {t`Căutarea nu a răspuns. Încearcă din nou.`}
                        </div>
                    ) : results.length > 0 ? (
                        <ul id={`${searchId}-listbox`} role="listbox" className="py-2 divide-y divide-slate-100 dark:divide-slate-700">
                            {results.map((entity, index) => (
                                <SearchResultItem
                                    key={entity.cui}
                                    id={`${searchId}-result-${index}`}
                                    entity={entity}
                                    isActive={activeIndex === index}
                                    selectionBehavior={selectionBehavior}
                                    trailingContent={renderResultTrailing?.(entity)}
                                    icon={renderResultIcon?.(entity)}
                                    wrapName={wrapResultNames}
                                    onClick={(e) => {
                                        // Allow browser default for new-tab/window gestures
                                        if (e.metaKey || e.ctrlKey) {
                                            handleSelection(index, { skipNavigate: true });
                                            return;
                                        }
                                        e.preventDefault();
                                        handleSelection(index);
                                    }}
                                />
                            ))}
                        </ul>
                    ) : (
                        <div className="p-6 text-xl text-slate-500 dark:text-slate-400 text-center">
                            <Trans>Nicio instituție găsită pentru „<strong>{debouncedSearchTerm}</strong>”.</Trans>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
