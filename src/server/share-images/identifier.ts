/** The public sitemap spelling. Reject aliases before constructing cache keys or issuing reads. */
export function isShareCui(value: string | undefined): value is string {
  return typeof value === 'string' && /^[1-9][0-9]{0,9}$/u.test(value)
}
