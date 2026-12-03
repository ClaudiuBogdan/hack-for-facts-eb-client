import { expect, it } from "vitest";
import config from "../../lingui.runtime.config";

it("keeps the active translation when an obsolete PO entry shares its ID", async () => {
  const catalog = await config.format?.parse(
    'msgid "City hall"\nmsgstr "Primărie"\n\n' +
      '#~ msgid "City hall"\n#~ msgstr "Vechi"\n\n' +
      '#~ msgid "Removed"\n#~ msgstr "Eliminat"\n',
    { locale: "ro", sourceLocale: "en", filename: "messages.po" },
  );
  expect(Object.values(catalog ?? {}).map((entry) => entry.translation)).toEqual(["Primărie"]);
});
