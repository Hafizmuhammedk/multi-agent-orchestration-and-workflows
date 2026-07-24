import { useEffect, type ReactNode } from 'react'

export interface ChatLayoutProps {
  children?: ReactNode
  sidebar: ReactNode
  header?: ReactNode
  composer?: ReactNode
  mobileNavigation?: ReactNode
  agentPanel?: ReactNode
  isMobileSidebarOpen?: boolean
  isMobileAgentPanelOpen?: boolean
  onMobileSidebarClose?: () => void
  onMobileAgentPanelClose?: () => void
}

export function ChatLayout({
  children,
  sidebar,
  header,
  composer,
  mobileNavigation,
  agentPanel,
  isMobileSidebarOpen = false,
  isMobileAgentPanelOpen = false,
  onMobileSidebarClose,
  onMobileAgentPanelClose,
}: ChatLayoutProps) {
  useEffect(() => {
    if (!isMobileSidebarOpen) {
      return
    }

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onMobileSidebarClose?.()
      }
    }

    document.addEventListener('keydown', handleEscape)

    return () => document.removeEventListener('keydown', handleEscape)
  }, [isMobileSidebarOpen, onMobileSidebarClose])

  useEffect(() => {
    if (!isMobileAgentPanelOpen) return

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onMobileAgentPanelClose?.()
    }

    document.addEventListener('keydown', handleEscape)
    return () => document.removeEventListener('keydown', handleEscape)
  }, [isMobileAgentPanelOpen, onMobileAgentPanelClose])

  return (
    <div className="h-dvh min-h-0 overflow-hidden bg-background text-on-surface">
      <div className="flex h-full min-h-0 w-full">
        <button
          aria-label="Close navigation"
          className={`fixed inset-0 z-40 bg-black/60 backdrop-blur-[2px] transition-opacity duration-200 md:hidden ${
            isMobileSidebarOpen
              ? 'pointer-events-auto opacity-100'
              : 'pointer-events-none opacity-0'
          }`}
          onClick={onMobileSidebarClose}
          type="button"
        />

        <aside
          aria-label="Primary navigation"
          className={`fixed inset-y-0 left-0 z-50 h-full w-[min(280px,85vw)] shrink-0 border-r border-outline-variant bg-surface-container-lowest shadow-2xl transition-[transform,visibility] duration-200 ease-out md:static md:z-auto md:w-[280px] md:translate-x-0 md:visible md:shadow-none ${
            isMobileSidebarOpen
              ? 'visible translate-x-0'
              : 'invisible -translate-x-full'
          }`}
        >
          {sidebar}
        </aside>

        <main className="flex min-w-0 flex-1 flex-col overflow-hidden bg-background">
          {header ? <div className="h-16 shrink-0">{header}</div> : null}

          <div className="min-h-0 flex-1 overflow-hidden">{children}</div>

          {composer ? <div className="shrink-0">{composer}</div> : null}
          {mobileNavigation ? (
            <div className="shrink-0 md:hidden">{mobileNavigation}</div>
          ) : null}
        </main>

        {agentPanel ? (
          <>
            <aside
              aria-label="Live AI specialists"
              className="hidden h-full w-[320px] shrink-0 border-l border-outline-variant bg-surface-container-lowest lg:block"
            >
              {agentPanel}
            </aside>

            <button
              aria-label="Close specialists panel"
              className={`fixed inset-0 z-40 bg-black/60 backdrop-blur-[2px] transition-opacity duration-200 lg:hidden ${
                isMobileAgentPanelOpen
                  ? 'pointer-events-auto opacity-100'
                  : 'pointer-events-none opacity-0'
              }`}
              onClick={onMobileAgentPanelClose}
              type="button"
            />
            <aside
              aria-label="Live AI specialists"
              className={`fixed inset-y-0 right-0 z-50 h-full w-[min(320px,88vw)] border-l border-outline-variant bg-surface-container-lowest shadow-2xl transition-[transform,visibility] duration-300 ease-out lg:hidden ${
                isMobileAgentPanelOpen
                  ? 'visible translate-x-0'
                  : 'invisible translate-x-full'
              }`}
            >
              {agentPanel}
            </aside>
          </>
        ) : null}
      </div>
    </div>
  )
}
