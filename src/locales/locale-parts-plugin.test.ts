import { expect, it, vi } from 'vitest'
import { createLocalePartsPlugin } from '../../config/locale-parts-plugin'
import { generateLocaleParts } from '../../scripts/locale-parts'

vi.mock('../../scripts/locale-parts', () => ({ generateLocaleParts: vi.fn(async () => undefined) }))

it('generates before Vite loads its modules and refreshes the parts when a PO changes', async () => {
  const plugin = createLocalePartsPlugin()
  await plugin.buildStart()
  await plugin.buildStart()
  expect(generateLocaleParts).toHaveBeenCalledTimes(1)
  await plugin.handleHotUpdate({ file: 'src/locales/ro/parts/catalog-core.js' })
  expect(generateLocaleParts).toHaveBeenCalledTimes(1)
  await plugin.handleHotUpdate({ file: 'src/locales/ro/messages.po' })
  expect(generateLocaleParts).toHaveBeenCalledTimes(2)
})
