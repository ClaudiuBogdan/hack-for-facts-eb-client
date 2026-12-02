import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ApiAuthRequiredError } from "@/lib/api/auth-required";
import type { AuthContextValue } from "@/lib/auth/auth-store";
import type { PnrrLiveRelease } from "@/schemas/pnrr-live";
import {
  usePnrrLiveOrganization,
  usePnrrLiveOrganizationProfile,
  usePnrrLiveOrganizationProjects,
  usePnrrLiveProjectFacets,
  usePnrrLiveProjects,
  usePnrrLiveStatus,
} from "../../hooks/use-pnrr-live-data";
import {
  PnrrLiveOrganizationPage,
  PnrrLiveProjectsPage,
} from "./PnrrLivePages";

// The visitor, for the paging rule (owner, 1 December 2026): no provider
// (null) reads on as before.
const auth = vi.hoisted(() => ({ value: null as AuthContextValue | null }));
vi.mock("@/lib/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/auth")>()),
  useOptionalAuth: () => auth.value,
  AuthSignInButton: ({ children }: { readonly children: ReactNode }) => (
    <>{children}</>
  ),
}));
const visitor = (isLoaded: boolean, isSignedIn: boolean): AuthContextValue => ({
  isEnabled: true,
  isLoaded,
  isSignedIn,
  user: isSignedIn ? { id: "u1" } : null,
  signOut: async () => {},
});

vi.mock("@tanstack/react-router", () => ({
  Link: ({
    children,
    to,
  }: {
    readonly children: ReactNode;
    readonly to: string;
  }) => <a href={to}>{children}</a>,
}));

vi.mock("../../hooks/use-pnrr-live-data", () => ({
  usePnrrLiveStatus: vi.fn(),
  usePnrrLiveOrganization: vi.fn(),
  usePnrrLiveOrganizationProfile: vi.fn(),
  usePnrrLiveOrganizationProjects: vi.fn(),
  usePnrrLiveProjects: vi.fn(),
  usePnrrLiveProjectFacets: vi.fn(),
}));

const release: PnrrLiveRelease = {
  releaseId: "pnrr-release-v1:mipe-20261015",
  releaseKind: "mipe_scoped",
  state: "served",
  sourceSnapshotAt: "2026-10-15T00:00:00Z",
  completedAt: "2026-11-14T11:00:00Z",
  limitation: "",
  lanes: [
    {
      lane: "mipe_projects",
      state: "served",
      asOf: "2026-10-15",
      suspended: false,
      reasonCodes: [],
    },
  ],
};

const settled = <T,>(data: T) => ({ data, isLoading: false, error: null });

const cui = "11054529";
const project = {
  cursor: "project-cursor",
  node: {
    projectKey: "project-1",
    contractTitle: "Railway infrastructure renewal",
    beneficiaryCui: cui,
    beneficiaryName: "Railway Infrastructure Company",
    componentCode: "C4",
    snapshotDate: "2026-10-15",
    totalValueRon: "3000000",
  },
};

beforeEach(() => {
  vi.mocked(usePnrrLiveStatus).mockReturnValue(
    settled({
      pnrrCurrentRelease: release,
      // The organization's page from its projects alone, as the release serves it today.
      pnrrCapabilities: [
        {
          id: "organizations",
          releaseId: release.releaseId,
          state: "abstained",
          reasonCodes: ["capability_not_declared_for_release"],
          limitation: null,
        },
      ],
    }) as never,
  );
  vi.mocked(usePnrrLiveOrganization).mockReturnValue(
    settled(undefined) as never,
  );
  vi.mocked(usePnrrLiveOrganizationProfile).mockReturnValue(
    settled(undefined) as never,
  );
  vi.mocked(usePnrrLiveProjectFacets).mockReturnValue(
    settled(undefined) as never,
  );
});

afterEach(() => {
  auth.value = null;
});

describe("an organization's projects past the first page", () => {
  const projects = (overrides: Record<string, unknown> = {}) =>
    vi.mocked(usePnrrLiveOrganizationProjects).mockReturnValue({
      ...settled({ pages: [{ edges: [project] }] }),
      isSuccess: true,
      hasNextPage: true,
      isFetchingNextPage: false,
      fetchNextPage: vi.fn(),
      ...overrides,
    } as never);

  it("loads more for a visitor who may, as before", () => {
    projects();
    render(<PnrrLiveOrganizationPage cui={cui} />);
    expect(
      screen.getByRole("button", { name: "Load more" }),
    ).toBeInTheDocument();
  });

  it("offers an anonymous visitor the sign-in control instead, the projects shown kept", () => {
    auth.value = visitor(true, false);
    projects();
    render(<PnrrLiveOrganizationPage cui={cui} />);
    expect(
      screen.getByRole("link", { name: /Railway infrastructure renewal/ }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Load more" })).toBeNull();
    expect(
      screen.getByRole("button", {
        name: "Autentifică-te pentru a vedea mai mult",
      }),
    ).toBeInTheDocument();
  });

  it("turns a refused next page into the renewal, not the retry alert", () => {
    auth.value = visitor(true, true);
    projects({ error: new ApiAuthRequiredError() });
    render(<PnrrLiveOrganizationPage cui={cui} />);
    expect(
      screen.getByRole("link", { name: /Railway infrastructure renewal/ }),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/Additional records could not be loaded/),
    ).toBeNull();
    expect(
      screen.getByRole("button", {
        name: "Autentifică-te din nou pentru a vedea mai mult",
      }),
    ).toBeInTheDocument();
  });
});

describe("the projects list's cursor pages", () => {
  const page = (hasNextPage: boolean) =>
    vi.mocked(usePnrrLiveProjects).mockReturnValue(
      settled({
        edges: [],
        pageInfo: { hasNextPage, endCursor: hasNextPage ? "c2" : null },
      }) as never,
    );
  const readAfter = () =>
    (
      vi.mocked(usePnrrLiveProjects).mock.lastCall as unknown as readonly [
        { readonly after?: string },
      ]
    )[0].after;

  it("reads the first page for an anonymous visitor whose address carries a cursor", () => {
    auth.value = visitor(true, false);
    page(true);
    render(
      <PnrrLiveProjectsPage search={{ after: "c9" }} onSearch={vi.fn()} />,
    );
    expect(readAfter()).toBeUndefined();
  });

  it("reads the cursor's page for a signed-in visitor", () => {
    auth.value = visitor(true, true);
    page(true);
    render(
      <PnrrLiveProjectsPage search={{ after: "c9" }} onSearch={vi.fn()} />,
    );
    expect(readAfter()).toBe("c9");
  });

  it("shows the sign-in control, not the outage, for a later page refused", () => {
    auth.value = visitor(true, true);
    vi.mocked(usePnrrLiveProjects).mockReturnValue({
      data: undefined,
      isLoading: false,
      error: new ApiAuthRequiredError(),
    } as never);
    render(
      <PnrrLiveProjectsPage search={{ after: "c9" }} onSearch={vi.fn()} />,
    );
    expect(
      screen.queryByText("PNRR details are temporarily unavailable."),
    ).toBeNull();
    expect(
      screen.getByRole("button", {
        name: "Autentifică-te din nou pentru a vedea mai mult",
      }),
    ).toBeInTheDocument();
  });
});
