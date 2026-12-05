import type { ReactNode } from "react";
import { clientSourceUrl } from "@/lib/outside-source-url";

const CARD_CLASS = "border border-[var(--pnrr-border)] p-4";

/**
 * One source record on the PNRR sources page: a link to the record's page or document, or the same card as plain
 * text when the source gives only an API address (owner, 5 Dec 2026: an outside API is never a link). The schemas
 * already drop such addresses; this is the check at the point of drawing.
 */
export function PnrrSourceCard({
  source,
  children,
}: {
  /** The record's address as the API gives it; it becomes the link only when it is a page or a document. */
  readonly source: string | null | undefined;
  readonly children: ReactNode;
}) {
  const page = clientSourceUrl(source);
  return page ? (
    <a href={page} target="_blank" rel="noreferrer" className={CARD_CLASS}>
      {children}
    </a>
  ) : (
    <div className={CARD_CLASS}>{children}</div>
  );
}
