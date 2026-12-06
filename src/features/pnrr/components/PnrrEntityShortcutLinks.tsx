import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Trans, useLingui } from "@lingui/react/macro";
import { Building2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { fetchPnrrEntityKind } from "../api/pnrr-entity-kind";
import { entityLinksForKind } from "../lib/pnrr-entity-links";

type PnrrEntityShortcutLinksProps = {
  readonly cui: string | null | undefined;
  readonly entityLabel?: string;
  readonly className?: string;
  readonly compact?: boolean;
};

function normalizeEntityCui(cui: string | null | undefined): string | null {
  const digits = String(cui ?? "").replace(/\D/g, "");
  return /^[0-9]{2,10}$/.test(digits) ? digits : null;
}

// Our pages keep only the language: the PNRR filters mean nothing there.
const keepLanguage = (previous: Record<string, unknown>) =>
  typeof previous.lang === "string" ? { lang: previous.lang } : {};

const BUTTON_CLASS =
  "inline-flex items-center justify-center gap-2 border-2 border-[var(--pnrr-border)] font-black transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pnrr-blue)]";

/**
 * „Verifică entitatea": the beneficiary's PNRR profile, then our own pages for it, chosen by the kind the CUI identity
 * hub names (owner, 6 Dec 2026): an institution's budget and procurement, a company's profile and the contracts it
 * won, an NGO's profile. No outside platform. Nothing but the PNRR profile when the kind is unknown or unread.
 */
export function PnrrEntityShortcutLinks({
  cui,
  entityLabel,
  className,
  compact = false,
}: PnrrEntityShortcutLinksProps) {
  const { i18n } = useLingui();
  const normalizedCui = normalizeEntityCui(cui);
  const kind = useQuery({
    queryKey: ["pnrr-entity-kind", normalizedCui],
    queryFn: ({ signal }) => fetchPnrrEntityKind(normalizedCui!, signal),
    enabled: normalizedCui !== null,
    staleTime: 24 * 60 * 60_000,
  });
  if (!normalizedCui) return null;

  const size = compact ? "h-8 px-2 text-xs" : "h-9 px-3 text-sm";
  const links = entityLinksForKind(kind.data ?? null);

  return (
    <div
      className={cn(
        "border-2 border-[var(--pnrr-border)] bg-[var(--pnrr-card)]",
        compact ? "p-3" : "p-4",
        className,
      )}
    >
      <p className="mb-2 text-xs font-black uppercase tracking-wide text-[var(--pnrr-muted)]">
        <Trans>Check entity</Trans>
      </p>
      {entityLabel && (
        <p className="mb-3 text-sm font-black uppercase leading-snug text-[var(--pnrr-fg)]">
          {entityLabel} · CUI {normalizedCui}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Link
          to="/pnrr/organizatii/$cui"
          params={{ cui: normalizedCui }}
          search={keepLanguage as never}
          onClick={(event) => event.stopPropagation()}
          className={cn(
            BUTTON_CLASS,
            "bg-[var(--pnrr-fg)] text-[var(--pnrr-bg)] hover:bg-[var(--pnrr-card)] hover:text-[var(--pnrr-fg)]",
            size,
          )}
        >
          <Trans>View PNRR profile</Trans>
          <Building2 className={compact ? "h-3.5 w-3.5" : "h-4 w-4"} />
        </Link>
        {kind.isPending ? (
          // The kind is on its way: the buttons' room is kept, so nothing moves when they come.
          <span
            data-testid="pnrr-entity-links-pending"
            aria-hidden="true"
            className={cn("inline-block w-40 animate-pulse bg-[var(--pnrr-border)]/15", compact ? "h-8" : "h-9")}
          />
        ) : (
          links.map((link) => (
            <Link
              key={link.to}
              to={link.to}
              params={{ cui: normalizedCui }}
              search={keepLanguage as never}
              onClick={(event) => event.stopPropagation()}
              className={cn(
                BUTTON_CLASS,
                "bg-[var(--pnrr-bg)] text-[var(--pnrr-fg)] hover:bg-[var(--pnrr-fg)] hover:text-[var(--pnrr-bg)]",
                size,
              )}
            >
              {i18n._(link.label)}
            </Link>
          ))
        )}
      </div>
    </div>
  );
}
