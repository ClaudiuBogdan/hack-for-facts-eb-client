import { describe, expect, it } from 'vitest'
import { APP_TOAST_OFFSET_CLASS, APP_TOASTER_PROPS } from './app-toaster'

describe('APP_TOASTER_PROPS', () => {
  it('toasts clear the phone dock below 768 px, at every width sonner calls mobile', () => {
    expect(APP_TOASTER_PROPS.offset).toEqual({ bottom: 'var(--app-toast-bottom,24px)' })
    expect(APP_TOASTER_PROPS.mobileOffset).toEqual({ bottom: 'var(--app-toast-bottom,24px)' })
    expect(APP_TOAST_OFFSET_CLASS).toBe('[--app-toast-bottom:calc(env(safe-area-inset-bottom)_+_5rem)] md:[--app-toast-bottom:24px]')
    expect(APP_TOASTER_PROPS.toastOptions?.classNames?.actionButton).toMatch(/max-md:!h-11/)
  })
})
