import { render, screen } from "@/test/test-utils";
import { describe, expect, it, vi } from "vitest";
import { EntityAnalyticsTable } from "./EntityAnalyticsTable";
vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, search }: { children: React.ReactNode; search?: (previous: Record<string, unknown>) => Record<string, unknown> }) => (
    <a href={`?${new URLSearchParams(Object.entries(search ? search({ lang: "en" }) : {}).map(([key, value]) => [key, String(value)])).toString()}`}>{children}</a>
  ),
}));

const row = {
  entity_cui: "111",
  entity_name: "Annual observation",
  amount: 123,
  total_amount: 500,
  population: null,
  per_capita_amount: 123,
};
describe("per-capita availability in the entity table", () => {
  it("renders a valid annual ratio even when there is no single multiyear population", () => {
    render(
      <EntityAnalyticsTable
        data={[row]}
        onSortChange={() => {}}
        columnPinning={{ left: [], right: [] }}
        columnVisibility={{}}
        columnSizing={{}}
        columnOrder={[]}
        currencyFormat="standard"
      />,
    );
    expect(screen.getByText(/123.*capita/)).toBeInTheDocument();
  });
  it("does not fabricate a ratio from a positive population when the metric is unavailable", () => {
    render(
      <EntityAnalyticsTable
        data={[{ ...row, population: 100, per_capita_amount: null }]}
        onSortChange={() => {}}
        columnPinning={{ left: [], right: [] }}
        columnVisibility={{}}
        columnSizing={{}}
        columnOrder={[]}
      />,
    );
    expect(screen.queryByText(/capita/)).not.toBeInTheDocument();
  });
});

/** The table ranks one year: each institution opens on that year, not on the site's default (6 Dec 2026). */
describe("links to the institutions' pages", () => {
  it("opens each institution on the table's year", () => {
    render(
      <EntityAnalyticsTable
        data={[row]}
        year={2025}
        onSortChange={() => {}}
        columnPinning={{ left: [], right: [] }}
        columnVisibility={{}}
        columnSizing={{}}
        columnOrder={[]}
      />,
    );
    expect(screen.getByRole("link", { name: "Annual observation" })).toHaveAttribute("href", "?lang=en&year=2025");
  });
});
