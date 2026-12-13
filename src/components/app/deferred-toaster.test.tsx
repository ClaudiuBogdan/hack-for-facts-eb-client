import { render, screen, waitFor } from '@testing-library/react'
import { toast } from 'sonner'
import { expect, it } from 'vitest'
import { DeferredToaster } from './deferred-toaster'
import { toast as shellToast } from '@/lib/shell-toast'

it('shows the first shell and page messages even when they arrive before the toaster subscribes', async () => {
  shellToast.error('Shell error')
  toast.success('Page success')
  toast.dismiss(toast.warning('Already dismissed'))
  render(<DeferredToaster />)
  await waitFor(() => expect(screen.getByText('Shell error').closest('[data-sonner-toast]')).toHaveAttribute('data-mounted', 'true'))
  await waitFor(() => expect(screen.getByText('Page success').closest('[data-sonner-toast]')).toHaveAttribute('data-mounted', 'true'))
  expect(screen.queryByText('Already dismissed')).toBeNull()
})
