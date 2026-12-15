// Runs before every unit test file.
import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach, beforeEach, vi } from 'vitest'

// jsdom doesn't implement these. Harmless no-ops let code (and delayed timers) call them safely;
// tests that care can `vi.spyOn(URL, 'createObjectURL')`.
URL.createObjectURL ??= () => 'blob:jsdom'
URL.revokeObjectURL ??= () => {}

beforeEach(() => {
  localStorage.clear()
})

afterEach(() => {
  cleanup()
  // Undo every vi.spyOn(...) so fakes never leak from one test into the next.
  vi.restoreAllMocks()
})
