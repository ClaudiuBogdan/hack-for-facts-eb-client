import { readFile } from 'node:fs/promises'
import { Resvg } from '@resvg/resvg-js'
import satori from 'satori'
import { expect, it } from 'vitest'
import { renderEntityCard } from './existing/entity'
import { boundEntityFrameShadow } from './existing/entity-raster'
import { ShareWorkerPool } from './pool'

it('bounds the legacy shadow intermediate with pixels identical to the unbounded card under the same five Inter faces', async () => {
  const data = {
    badge: 'Test', title: 'Direcția de Învățământ și Cercetări din Câmpia Făgărașului',
    yearLabel: '2025', subtitle: 'Execuție bugetară', contextLine: 'Total · Anual',
    metaItems: ['Date de test'], kpis: [{ label: 'Venituri', value: '12 mil. lei', valueColor: '#0f172a' }],
    footerBrand: 'Transparenta.eu', footerLink: 'transparenta.eu/entities/12345678',
  }
  const weights = [[400, 'Regular'], [500, 'Medium'], [600, 'SemiBold'], [700, 'Bold'], [800, 'ExtraBold']] as const
  const fonts = await Promise.all(weights.map(async ([weight, face]) => ({
    name: 'Inter', weight, style: 'normal' as const, data: await readFile(`public/fonts/Inter/static/Inter_18pt-${face}.ttf`),
  })))
  const original = await satori(renderEntityCard({ data }), { width: 1200, height: 630, fonts })
  expect(boundEntityFrameShadow(original)).not.toBe(original)
  const expected = new Resvg(original, { font: { loadSystemFonts: false } }).render().asPng()
  const actual = await new ShareWorkerPool().run({ id: 'entity', locale: 'ro', data }, AbortSignal.timeout(2500))
  expect(actual && Buffer.from(actual).equals(expected)).toBe(true)
})
