import { describe, expect, it, vi } from 'vitest'

describe('the NGO finder in a build', () => {
  it.each([
    ['development', true],
    ['ci', true],
    ['nightly', true],
    ['production', false],
    ['e2e', false],
  ])('in %s: %s', async (environment, available) => {
    vi.resetModules()
    vi.stubGlobal('__APP_RUNTIME_CONFIG__', {
      VITE_APP_NAME: 'Test',
      VITE_APP_VERSION: '1',
      VITE_API_URL: 'http://localhost:3000',
      VITE_APP_ENVIRONMENT: environment,
    })
    const config = await vi.importActual<typeof import('./env')>('./env')
    expect(config.isNgoFinderAvailable()).toBe(available)
  })
})
