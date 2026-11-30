import { createFileRoute, redirect } from '@tanstack/react-router'
import { isCui, sirutaOfCui } from '@/features/elections/place/lib/cui-map'

/**
 * `/alegeri/loc?cui=<CUI>`: where the front door's places search lands. The city hall's CUI is joined to its SIRUTA
 * and the reader goes on to the place page; a CUI the table has no place for goes to the country's map, and the
 * bare address to the front door. Nothing renders here and nothing throws.
 */
export const Route = createFileRoute('/alegeri/loc/')({
  // A number, as the address writes digits bare: a string would be re-written quoted, one redirect more.
  validateSearch: (search: Record<string, unknown>): { cui?: number } => {
    const cui = typeof search.cui === 'number' || typeof search.cui === 'string' ? String(search.cui) : undefined
    return cui && isCui(cui) ? { cui: Number(cui) } : { cui: undefined }
  },
  // The reader's explicit language goes on with them (`lang`, the root's key).
  beforeLoad: async ({ search }) => {
    const lang = (search as Record<string, unknown>)['lang']
    const keep = typeof lang === 'string' ? { lang } : {}
    if (!search.cui) throw redirect({ to: '/alegeri', search: keep as never, replace: true })
    const csv = (await import('@/assets/data/uat-cui-map.csv?raw')).default
    const siruta = sirutaOfCui(csv, String(search.cui))
    if (siruta) throw redirect({ to: '/alegeri/loc/$siruta', params: { siruta }, search: keep as never, replace: true })
    throw redirect({ to: '/alegeri/analize', search: { ...keep, tip: 'harta' } as never, replace: true })
  },
})
