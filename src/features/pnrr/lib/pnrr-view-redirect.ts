import { redirect } from "@tanstack/react-router";
import type { SupportedLocale } from "@/lib/i18n";
import type { PnrrSearchState } from "@/schemas/pnrr";

/**
 * Where an address of the former PNRR list pages leads, for good: the
 * dashboard's view of the same data. It takes the language of the address
 * along, and a CUI, the one filter both had. These routes declare no
 * `validateSearch`: they read nothing else of the query, and one that throws
 * would answer a bad query with a 500.
 */
export function pnrrViewRedirect({
  view,
  locale,
  beneficiaryCui,
}: {
  readonly view: NonNullable<PnrrSearchState["view"]>;
  /** The language the root read in the address (`context.locale`). */
  readonly locale: SupportedLocale;
  readonly beneficiaryCui?: string | null;
}) {
  return redirect({
    to: "/pnrr",
    search: {
      view,
      ...(beneficiaryCui ? { beneficiaryCui } : {}),
      ...(locale === "en" ? { lang: locale } : {}),
    },
    replace: true,
    statusCode: 301,
  });
}
