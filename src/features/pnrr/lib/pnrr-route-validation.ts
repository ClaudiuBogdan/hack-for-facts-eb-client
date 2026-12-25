export function normalizePnrrCui(value: string): string | null {
  const normalized = value.trim().toUpperCase();
  const match = /^(?:RO)?([0-9]{2,10})$/.exec(normalized);
  return match?.[1] ?? null;
}
