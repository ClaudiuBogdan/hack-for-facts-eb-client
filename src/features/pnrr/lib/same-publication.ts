/**
 * Whether a release holds the publication known by `id`. The API may serve the same publication again under its id and a
 * version (`<id>.a2`): the same source data, answered in another form.
 */
export function isSamePublication(releaseId: string | undefined, id: string): boolean {
  return releaseId === id || (releaseId !== undefined && releaseId.startsWith(`${id}.`) && releaseId.length > id.length + 1)
}
