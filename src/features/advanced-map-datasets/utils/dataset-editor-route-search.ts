export type DatasetEditorValuesView = 'table' | 'map';

function readLocationSearchParam(name: string): string | undefined {
  if (typeof window === 'undefined') {
    return undefined;
  }

  const value = new URLSearchParams(window.location.search).get(name);
  if (typeof value !== 'string') {
    return undefined;
  }

  return value;
}

export function readDatasetEditorSearchString(
  rawSearch: unknown,
  key: string
): string | undefined {
  if (typeof rawSearch === 'object' && rawSearch !== null) {
    const rawValue = (rawSearch as Record<string, unknown>)[key];
    if (typeof rawValue === 'string') {
      return rawValue;
    }
    // A key the route's search carries, even as `undefined` (a value its reader could not read), is the route's
    // answer: the address still holds the unreadable value until the router rewrites it.
    if (Object.prototype.hasOwnProperty.call(rawSearch, key)) {
      return undefined;
    }
  }

  return readLocationSearchParam(key);
}

export function readDatasetEditorValuesView(rawSearch: unknown): DatasetEditorValuesView {
  return readDatasetEditorSearchString(rawSearch, 'valuesView') === 'map'
    ? 'map'
    : 'table';
}
