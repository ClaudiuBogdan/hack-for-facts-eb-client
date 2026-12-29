import { createLazyFileRoute } from "@tanstack/react-router";
import { useCallback, useMemo, useState } from "react";
import { t } from "@lingui/core/macro";
import { toast } from "sonner";
import { chartsStore, type StoredChart } from "@/components/charts/local-store/charts-store";
import { useSavedCharts } from "@/components/charts/hooks/use-saved-charts";
import { slugify } from "@/lib/utils";
import { usePersistedState } from "@/lib/hooks/usePersistedState";
import { FloatingQuickNav } from "@/components/ui/FloatingQuickNav";
import { ChartsListRedesign, type ActiveTab, type SortOption } from "@/components/charts/redesign/list/charts-list-redesign";
import { createDefaultExecutionYearReportPeriod } from "@/schemas/charts";

export const Route = createLazyFileRoute("/charts/")({
  component: ChartsListPage,
});

function ChartsListPage() {
  // The charts live in this browser's database, which the server cannot read: the first render matches the server's,
  // and the stored charts, categories and sort order are read once the page has hydrated.
  const { charts, setCharts, categories, setCategories, loaded, reload } = useSavedCharts();
  const [search, setSearch] = useState<string>("");
  const [activeTab, setActiveTab] = useState<ActiveTab>("all");
  const [sortBy, setSortBy] = usePersistedState<SortOption>("charts-page-sort-by", "newest", { readStoredValueAfterMount: true });

  const handleDeleteChart = useCallback(async (chartId: string) => {
    try {
      await chartsStore.deleteChart(chartId);
      setCharts((previousCharts) => previousCharts.filter((chart) => chart.id !== chartId));
      toast.success(t`Chart deleted`);
    } catch {
      toast.error(t`Failed to delete the chart. Please try again.`);
    }
  }, [setCharts]);

  // The list shows a star or a category at once; the write follows, and a failed one puts the list back as stored.
  const writeInBackground = useCallback((write: Promise<void>) => {
    write.catch(() => {
      toast.error(t`The change could not be saved in this browser.`);
      void reload();
    });
  }, [reload]);

  const handleToggleFavorite = useCallback((chartId: string) => {
    const wasFavorite = charts.find((chart) => chart.id === chartId)?.favorite ?? false;
    setCharts((previousCharts) => previousCharts.map((chart) => (chart.id === chartId ? { ...chart, favorite: !wasFavorite } : chart)));
    toast.success(wasFavorite ? t`Removed from favorites` : t`Added to favorites`);
    writeInBackground(chartsStore.toggleChartFavorite(chartId));
  }, [charts, setCharts, writeInBackground]);

  // Backup/Restore moved into ChartsBackupRestore component

  const totalCount = charts.length;
  const favoritesCount = useMemo(
    () => charts.filter((chart) => chart.favorite).length,
    [charts]
  );

  const baseFilteredSortedCharts = useMemo(() => {
    const rawQuery = search.trim();
    const hashtagMatches = Array.from(rawQuery.matchAll(/#([\p{L}\p{N}_-]+)/gu)).map((m) =>
      slugify(m[1])
    );
    const queryText = rawQuery.replace(/#([\p{L}\p{N}_-]+)/gu, " ").trim().toLowerCase();

    const byQuery = (c: StoredChart) => {
      const textMatch =
        queryText.length === 0 ||
        c.title.toLowerCase().includes(queryText) ||
        (c.description ?? "").toLowerCase().includes(queryText);

      if (hashtagMatches.length === 0) return textMatch;

      const chartCategorySlugs = (c.categories ?? [])
        .map((id) => categories.find((cat) => cat.id === id)?.name)
        .filter(Boolean)
        .map((name) => slugify(name as string));

      const tagsMatch = hashtagMatches.every((t) =>
        chartCategorySlugs.some((slug) => slug.startsWith(t))
      );

      return textMatch && tagsMatch;
    };

    const sorted = (input: readonly StoredChart[]): StoredChart[] => {
      const arr = [...input];
      switch (sortBy) {
        case "oldest":
          return arr.sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
        case "a-z":
          return arr.sort((a, b) => a.title.localeCompare(b.title));
        case "z-a":
          return arr.sort((a, b) => b.title.localeCompare(a.title));
        case "favorites-first":
          return arr.sort((a, b) => Number(b.favorite) - Number(a.favorite));
        case "newest":
        default:
          return arr.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
      }
    };

    return sorted(charts.filter(byQuery));
  }, [charts, search, sortBy, categories]);

  const handleToggleChartCategory = useCallback((chartId: string, categoryId: string) => {
    setCharts((prev) => prev.map((c) => c.id === chartId ? { ...c, categories: (c.categories ?? []).includes(categoryId) ? (c.categories ?? []).filter((id) => id !== categoryId) : [...(c.categories ?? []), categoryId] } : c));
    writeInBackground(chartsStore.toggleChartCategory(chartId, categoryId));
  }, [setCharts, writeInBackground]);

  const quickNav = (
    <FloatingQuickNav
      mapViewType="UAT"
      mapActive
      tableActive
      filterInput={{
        entity_cuis: [],
        uat_ids: [],
        county_codes: [],
        report_period: createDefaultExecutionYearReportPeriod(),
        account_category: 'ch',
        normalization: 'total',
      }}
    />
  );

  return (
    <>
      {quickNav}
      <ChartsListRedesign
        totalCount={totalCount}
        favoritesCount={favoritesCount}
        search={search}
        onSearchChange={setSearch}
        sortBy={sortBy}
        onSortChange={setSortBy}
        activeTab={activeTab}
        onActiveTabChange={setActiveTab}
        categories={categories}
        loaded={loaded}
        onCategoriesChange={setCategories}
        matching={baseFilteredSortedCharts}
        onDelete={handleDeleteChart}
        onToggleFavorite={handleToggleFavorite}
        onToggleCategory={handleToggleChartCategory}
        onReload={() => void reload()}
      />
    </>
  );
}
