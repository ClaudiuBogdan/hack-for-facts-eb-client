type MessageDescriptor = { id?: string; message?: string };

const normalizeValues = (
  values: Record<string, unknown> | unknown[] | undefined
) => {
  if (!values) {
    return undefined;
  }
  if (Array.isArray(values)) {
    return values.reduce<Record<string, unknown>>((acc, value, index) => {
      acc[String(index)] = value;
      return acc;
    }, {});
  }
  return values;
};

const formatMessage = (
  message: string,
  values: Record<string, unknown> | unknown[] | undefined
) => {
  const normalized = normalizeValues(values);
  if (!normalized || Object.keys(normalized).length === 0) {
    return message;
  }
  let output = message;
  for (const [key, value] of Object.entries(normalized)) {
    output = output.split(`{${key}}`).join(String(value));
  }
  return output;
};

export const i18n = {
  _: (
    message: string | MessageDescriptor,
    values?: Record<string, unknown> | unknown[]
  ) => {
    const messageString =
      typeof message === "string" ? message : message.message ?? message.id ?? "";
    return formatMessage(messageString, values);
  },
  locale: "en",
  locales: ["en"],
  activate: () => {},
  load: () => {},
  loadAndActivate: (_options: { locale: string; messages: Record<string, unknown> }) => {},
};

/**
 * A stand-in for Lingui's `setupI18n`: an instance that translates a descriptor's id from the messages loaded for its
 * active language, else falls back to the source message, as Lingui does. Compiled catalogs are not parsed: tests load
 * plain strings.
 */
export function setupI18n() {
  const catalogs: Record<string, Record<string, unknown>> = {};
  let active = "en";
  return {
    get locale() {
      return active;
    },
    load: (locale: string, messages: Record<string, unknown>) => {
      catalogs[locale] = { ...(catalogs[locale] ?? {}), ...messages };
    },
    activate: (locale: string) => {
      active = locale;
    },
    loadAndActivate: ({ locale, messages }: { locale: string; messages: Record<string, unknown> }) => {
      catalogs[locale] = { ...messages };
      active = locale;
    },
    _: (message: string | MessageDescriptor, values?: Record<string, unknown> | unknown[]) => {
      const descriptor = typeof message === "string" ? { id: message } : message;
      const translated = descriptor.id === undefined ? undefined : catalogs[active]?.[descriptor.id];
      return formatMessage(typeof translated === "string" ? translated : (descriptor.message ?? descriptor.id ?? ""), values);
    },
  };
}
