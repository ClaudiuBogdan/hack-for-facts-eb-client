import type { ToasterProps } from 'sonner'

/**
 * Sets `--app-toast-bottom` on the Toaster's wrapper: 8 px above the phone's bottom dock (4.5rem) below 768 px, sonner's own
 * 24 px from `md` up. Sonner switches to its mobile offset at 600 px, not 768, so both offsets read the variable.
 */
export const APP_TOAST_OFFSET_CLASS = '[--app-toast-bottom:calc(env(safe-area-inset-bottom)_+_5rem)] md:[--app-toast-bottom:24px]'

export const APP_TOASTER_PROPS: Pick<ToasterProps, 'offset' | 'mobileOffset' | 'toastOptions'> = {
  offset: { bottom: 'var(--app-toast-bottom,24px)' },
  mobileOffset: { bottom: 'var(--app-toast-bottom,24px)' },
  // Sonner's own button height wins over a plain utility.
  toastOptions: { classNames: { actionButton: 'max-md:!h-11' } },
}
