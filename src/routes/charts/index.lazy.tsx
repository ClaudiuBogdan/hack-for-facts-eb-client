import { createLazyFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { ChartCategory, StoredChart, getChartsStore } from "@/components/charts/chartsStore";
import { slugify } from "@/lib/utils";
import { usePersistedState } from "@/lib/hooks/usePersistedState";
import { FloatingQuickNav } from "@/components/ui/FloatingQuickNav";
import { ChartsListRedesign, type ActiveTab, type SortOption } from "@/components/charts/redesign/list/charts-list-redesign";
import { createDefaultExecutionYearReportPeriod } from "@/schemas/charts";

export const Route = createLazyFileRoute("/charts/")({
  component: ChartsListPage,
});

// Get store lazily on first use to avoid SSR issues
const getStore = () => getChartsStore();

function ChartsListPage() {
  // The charts live in this browser's storage, which the server cannot read:
  // the first render matches the server's, and the stored charts, categories
  // and sort order are read once the page has hydrated.
  const [charts, setCharts] = useState<StoredChart[]>([]);
  const [search, setSearch] = useState<string>("");
  const [activeTab, setActiveTab] = useState<ActiveTab>("all");
  const [sortBy, setSortBy] = usePersistedState<SortOption>("charts-page-sort-by", "newest", { readStoredValueAfterMount: true });
  const [categories, setCategories] = useState<readonly ChartCategory[]>([]);

  const handleDeleteChart = useCallback(async (chartId: string) => {
    try {
      await getStore().deleteChart(chartId);
      setCharts((previousCharts) => previousCharts.filter((chart) => chart.id !== chartId));
      toast.success("Chart deleted");
    } catch (error) {
      console.error("Failed to delete chart:", error);
      toast.error("Failed to delete the chart. Please try again.");
    }
  }, []);

  const handleToggleFavorite = useCallback((chartId: string) => {
    getStore().toggleChartFavorite(chartId);
    setCharts((previousCharts) => {
      const chartBeforeToggle = previousCharts.find((c) => c.id === chartId);
      const updatedCharts = previousCharts.map((chart) =>
        chart.id === chartId ? { ...chart, favorite: !chart.favorite } : chart
      );
      toast.success(
        chartBeforeToggle?.favorite ? "Removed from Favorites" : "Added to Favorites"
      );
      return updatedCharts;
    });
  }, []);

  useEffect(() => {
    const reloadFromStorage = () => {
      setCharts(getStore().loadSavedCharts({ filterDeleted: true, sort: true }));
      setCategories(getStore().loadCategories());
    };
    reloadFromStorage();
    window.addEventListener("storage", reloadFromStorage);
    return () => window.removeEventListener("storage", reloadFromStorage);
  }, []);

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
    getStore().toggleChartCategory(chartId, categoryId);
    setCharts((prev) => prev.map((c) => c.id === chartId ? { ...c, categories: (c.categories ?? []).includes(categoryId) ? (c.categories ?? []).filter((id) => id !== categoryId) : [...(c.categories ?? []), categoryId] } : c));
  }, []);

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
        onCategoriesChange={(next) => setCategories(next)}
        matching={baseFilteredSortedCharts}
        onDelete={handleDeleteChart}
        onToggleFavorite={handleToggleFavorite}
        onToggleCategory={handleToggleChartCategory}
        onReload={() => {
          setCharts(getStore().loadSavedCharts({ filterDeleted: true, sort: true }));
          setCategories(getStore().loadCategories());
        }}
        onRefreshCharts={() => setCharts(getStore().loadSavedCharts({ filterDeleted: true, sort: true }))}
      />
    </>
  );
}
