import { useEffect, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { SignInToSeeMore } from "@/components/auth/sign-in-to-see-more";
import { useHoldLaterPage, usePagingGate } from "@/components/auth/use-paging-gate";
import { isAuthRequired } from "@/lib/api/auth-required";
import type { ParliamentGroupsSearch } from "@/schemas/parliament";
import { useParliamentMembers } from "../hooks/use-parliament-data";
import { ChamberCompositionSection } from "./chamber-composition-section";
import { MembersFilters } from "./members-filters";
import { MembersTable, MembersTableSkeleton } from "./members-table";
import { ParliamentGroupsFloatingBar } from "./parliament-groups-floating-bar";
import { ParliamentInlineLoadError } from "./parliament-load-error-page";
import { DEFAULT_MEMBERS_PAGE_SIZE } from "../lib/table-theme";
import { PARLIAMENT_UNDER_BAR_SCROLL_MARGIN_CLASS } from "../lib/parliament-bar";
import { parliamentSiteKeys } from "../lib/parliament-list-address";
import { cn } from "@/lib/utils";

type Props = {
  readonly search: ParliamentGroupsSearch;
};

/** Groups tab — members directory and hemicycle composition charts */
export function ParliamentGroupsContent({ search }: Props) {
  const navigate = useNavigate({ from: "/parlament/grupuri/" });
  // An anonymous visitor reads the first page only (owner, 1 December 2026):
  // `?page=N` stays in the address and is read once the visitor is known to be
  // signed in. Until then the list, its pager and its count are page 1's.
  const holdPage = useHoldLaterPage((search.page ?? 1) > 1);
  const readSearch = holdPage ? { ...search, page: 1 } : search;
  const { data, isLoading, isError, error, refetch } =
    useParliamentMembers(readSearch);
  const gate = usePagingGate({
    hasMore: data !== undefined && data.page < data.totalPages,
    error,
  });
  const filtersAnchorRef = useRef<HTMLDivElement>(null);
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);
  const [findRepOpen, setFindRepOpen] = useState(false);

  const searchRef = useRef(search);
  searchRef.current = search;

  useEffect(() => {
    if (search.find !== "1" && search.find !== 1) return;

    setFindRepOpen(true);
    const { find: _find, ...restSearch } = searchRef.current;
    void navigate({
      search: restSearch,
      replace: true,
      resetScroll: false,
    });
  }, [navigate, search.find]);

  const handleSearchChange = (next: ParliamentGroupsSearch) => {
    void navigate({
      search: {
        ...next,
        find: undefined,
      },
      replace: true,
      resetScroll: false,
    });
  };

  const handlePageChange = (page: number) => {
    void navigate({
      search: {
        ...search,
        page,
      },
      replace: true,
      resetScroll: false,
    });
  };

  const handleClearFilters = () => {
    void navigate({
      // The language stays: clearing the filters does not change the page's language.
      search: { ...parliamentSiteKeys(search), page: 1 },
      replace: true,
      resetScroll: false,
    });
  };

  return (
    <>
      <ParliamentGroupsFloatingBar
        anchorRef={filtersAnchorRef}
        search={search}
        onSearchChange={handleSearchChange}
        onClearAll={handleClearFilters}
        onOpenFilters={() => setFilterSheetOpen(true)}
        onFindRep={() => setFindRepOpen(true)}
      />

      <div className="space-y-8">
        <section id="membri" className={cn(PARLIAMENT_UNDER_BAR_SCROLL_MARGIN_CLASS, "space-y-6")}>
          <div ref={filtersAnchorRef}>
            <MembersFilters
              search={search}
              onSearchChange={handleSearchChange}
              filterSheetOpen={filterSheetOpen}
              onFilterSheetOpenChange={setFilterSheetOpen}
              findRepOpen={findRepOpen}
              onFindRepOpenChange={setFindRepOpen}
            />
          </div>

          {isLoading ? (
            <MembersTableSkeleton
              rowCount={search.pageSize ?? DEFAULT_MEMBERS_PAGE_SIZE}
            />
          ) : isError && isAuthRequired(error) && !data ? (
            // A later page the API refused: no retry brings it, signing in does.
            // With rows on screen they stay, and the pager offers it.
            <SignInToSeeMore state={gate === "renew" ? "renew" : "sign-in"} />
          ) : isError && !isAuthRequired(error) ? (
            <ParliamentInlineLoadError
              title="Lista parlamentarilor nu a putut fi încărcată"
              description="Serviciul de date nu a răspuns. Reîncearcă înainte de a concluziona că nu există membri pentru filtrele alese."
              onRetry={() => void refetch()}
            />
          ) : data ? (
            <MembersTable
              page={data}
              search={search}
              gate={gate}
              onPageChange={handlePageChange}
              onClearFilters={handleClearFilters}
            />
          ) : (
            <MembersTable
              page={{
                members: [],
                total: 0,
                page: 1,
                pageSize: DEFAULT_MEMBERS_PAGE_SIZE,
                totalPages: 1,
              }}
              search={search}
              onPageChange={handlePageChange}
              onClearFilters={handleClearFilters}
            />
          )}
        </section>

        <ChamberCompositionSection chamber="camera" search={search} />
        <ChamberCompositionSection chamber="senat" search={search} />
      </div>
    </>
  );
}
