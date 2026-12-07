import { dynamicActivate } from "@/lib/i18n";
import { useLingui } from "@lingui/react/macro";
import { SegmentedChoice } from "@/components/sidebar/segmented-choice";
import { RailIndicator } from "@/components/sidebar/rail-indicator";
import { FlagGb, FlagRo } from "@/components/sidebar/flag-icons";
import { Analytics } from "@/lib/analytics";
import { getUserLocale } from "@/lib/utils";
import { useLocation, useRouter } from "@tanstack/react-router";
import { reloadDocumentAt } from "@/lib/reload-document";

export function LanguageToggle() {
  const { t } = useLingui();
  const userLocale = getUserLocale();
  const router = useRouter();
  const location = useLocation();

  async function setLocale(locale: "en" | "ro"): Promise<void> {
    const currentPath =
      typeof window !== "undefined" ? window.location.pathname : location.pathname;
    await dynamicActivate(locale, { pathname: currentPath });
    document.documentElement.setAttribute("lang", locale);
    Analytics.capture(Analytics.EVENTS.LanguageChanged, { locale });
    const hasLocalePrefix = /^\/(en|ro)(\/|$)/.test(currentPath);
    const nextPath = hasLocalePrefix
      ? currentPath.replace(/^\/(en|ro)/, `/${locale}`)
      : currentPath;
    // The address alone carries the language (owner, 3 Dec 2026): a learning page's prefix, else `lang=en` for
    // English and no `lang` for Romanian. The reader stays on the same section (its fragment).
    // Hard reload required, as some components don't update the translation immediately. In place of the current
    // entry and with its history state kept: the cookie settings carry the reader's way back there.
    const next = router.buildLocation({
      to: nextPath,
      search: (prev: Record<string, unknown>) => ({ ...prev, lang: !hasLocalePrefix && locale === "en" ? "en" : undefined }),
      hash: true,
    } as Parameters<typeof router.buildLocation>[0]);
    reloadDocumentAt(next.href);
  }

  return (
    <SegmentedChoice
      label={t`Limbă`}
      value={userLocale === "en" ? "en" : "ro"}
      onChange={(next) => void setLocale(next)}
      options={[
        { value: "ro", label: "RO", title: "Română", name: "Română" },
        { value: "en", label: "EN", title: "English", name: "English" },
      ]}
    />
  );
}

/** The collapsed rail's mark for the language in use: its flag. */
export function LanguageIndicator() {
  const { t } = useLingui();
  return getUserLocale() === "en"
    ? <RailIndicator icon={FlagGb} label={t`Limbă: English`} />
    : <RailIndicator icon={FlagRo} label={t`Limbă: română`} />;
}
