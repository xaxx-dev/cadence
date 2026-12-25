import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AppStatus } from './AppStatus'

/** Stands in for the service worker, which only exists in the built app (see e2e/offline.spec.ts). */
const worker = vi.hoisted(() => ({ needRefresh: false, update: vi.fn() }))
vi.mock('virtual:pwa-register/react', () => ({
  useRegisterSW: () => ({ needRefresh: [worker.needRefresh], updateServiceWorker: worker.update }),
}))

describe('AppStatus', () => {
  beforeEach(() => {
    worker.needRefresh = false
    worker.update.mockClear()
  })

  it('shows only the tagline when there is nothing new', () => {
    render(<AppStatus />)
    expect(screen.getByText('Initiative tracker')).toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('offers a new version, and only updates when asked', async () => {
    worker.needRefresh = true
    render(<AppStatus />)
    expect(screen.getByText('New version ready')).toBeInTheDocument()
    expect(worker.update).not.toHaveBeenCalled()

    await userEvent.click(screen.getByRole('button', { name: 'Update' }))
    expect(worker.update).toHaveBeenCalledOnce()
  })
})
