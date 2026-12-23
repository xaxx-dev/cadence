import { useRegisterSW } from 'virtual:pwa-register/react'

/**
 * The line beside the app's name. Also starts the service worker, which saves the app for offline use
 * (set up in vite.config.ts). A new version is downloaded in the background and then waits: it never reloads
 * the page during a fight. Without the button, it is used once Cadence was closed everywhere.
 */
export function AppStatus() {
  const {
    needRefresh: [updateReady],
    updateServiceWorker,
  } = useRegisterSW()

  return (
    <div className="app-status">
      <p className="tagline" aria-live="polite">
        {updateReady ? 'New version ready' : 'Initiative tracker'}
      </p>
      {updateReady && (
        <button
          type="button"
          title="Reloads Cadence. Your fight is kept."
          onClick={() => void updateServiceWorker()}
        >
          Update
        </button>
      )}
    </div>
  )
}
