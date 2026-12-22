import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'

export interface SidebarTab {
  id: string
  label: ReactNode
  content: ReactNode
}

interface Props {
  /** The first one is open to begin with. */
  tabs: SidebarTab[]
  /** What the tabs are about, e.g. the open campaign. When it changes, the first tab opens again. */
  subject: string
}

/**
 * Shows one panel at a time. The others stay in the page, hidden, so a half-filled form is still there
 * when you come back to it.
 */
export function SidebarTabs({ tabs, subject }: Props) {
  const [picked, setPicked] = useState({ subject, tabId: tabs[0].id })
  const buttons = useRef(new Map<string, HTMLButtonElement>())
  const id = useId()

  // Forgets the choice at once, so coming back to a campaign also starts on the first tab.
  if (picked.subject !== subject) setPicked({ subject, tabId: tabs[0].id })
  const open = (picked.subject === subject && tabs.find((t) => t.id === picked.tabId)) || tabs[0]

  function handleKeyDown(e: KeyboardEvent) {
    const last = tabs.length - 1
    const now = tabs.indexOf(open)
    const targets: Record<string, number> = {
      ArrowRight: now === last ? 0 : now + 1,
      ArrowLeft: now === 0 ? last : now - 1,
      Home: 0,
      End: last,
    }
    const target = tabs[targets[e.key]]
    if (!target) return
    e.preventDefault() // Home and End would also scroll the page
    setPicked({ subject, tabId: target.id })
    buttons.current.get(target.id)?.focus()
  }

  return (
    <div className="panel">
      <div className="tabs" role="tablist" aria-label="Add to the fight" onKeyDown={handleKeyDown}>
        {tabs.map((t) => (
          <button
            key={t.id}
            ref={(el) => {
              if (el) buttons.current.set(t.id, el)
              else buttons.current.delete(t.id)
            }}
            type="button"
            role="tab"
            id={`${id}-${t.id}-tab`}
            aria-selected={t === open}
            aria-controls={`${id}-${t.id}-panel`}
            // The Tab key stops at the open tab only; the arrow keys go to the others.
            tabIndex={t === open ? 0 : -1}
            onClick={() => setPicked({ subject, tabId: t.id })}
          >
            {t.label}
          </button>
        ))}
      </div>
      {tabs.map((t) => (
        <div
          key={t.id}
          role="tabpanel"
          id={`${id}-${t.id}-panel`}
          aria-labelledby={`${id}-${t.id}-tab`}
          hidden={t !== open}
        >
          {t.content}
        </div>
      ))}
    </div>
  )
}
