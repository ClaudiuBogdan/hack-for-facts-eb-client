import { describe, expect, it, vi } from 'vitest'

describe('ANAF release switch', () => {
  it.each([
    ['development', undefined, false],
    ['development', 'false', false],
    ['development', 'true', true],
    ['production', 'true', false],
  ] as const)('checks the deployment %s and explicit opt-in %s', async (environment, flag, enabled) => {
    vi.resetModules()
    vi.stubGlobal('__APP_RUNTIME_CONFIG__', {
      VITE_APP_NAME: 'Test',
      VITE_APP_VERSION: '1',
      VITE_API_URL: 'http://localhost:3000',
      VITE_APP_ENVIRONMENT: environment,
      VITE_ANAF_SECONDARY_LINKS_ENABLED: flag,
    })
    const config = await vi.importActual<typeof import('./env')>('./env')
    expect(config.isAnafSecondaryLinksEnabled()).toBe(enabled)
    expect(config.getPublicRuntimeConfig().VITE_ANAF_SECONDARY_LINKS_ENABLED).toBe(flag)
  })
})
