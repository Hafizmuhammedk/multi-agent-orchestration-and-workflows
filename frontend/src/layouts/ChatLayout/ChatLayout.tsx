import { useEffect, useRef, type ReactNode, type RefObject } from 'react'

export interface ChatLayoutProps {
  children?: ReactNode
  sidebar: ReactNode
  header?: ReactNode
  composer?: ReactNode
  mobileNavigation?: ReactNode
  agentPanel?: ReactNode
  isAgentPanelOpen?: boolean
  isSidebarOpen?: boolean
  isMobileSidebarOpen?: boolean
  isMobileAgentPanelOpen?: boolean
  onMobileSidebarClose?: () => void
  onMobileAgentPanelClose?: () => void
  onSidebarClose?: () => void
  onAgentPanelClose?: () => void
  agentPanelToggleRef?: RefObject<HTMLButtonElement | null>
  sidebarToggleRef?: RefObject<HTMLButtonElement | null>
}

export function ChatLayout({
  children,
  sidebar,
  header,
  composer,
  mobileNavigation,
  agentPanel,
  isAgentPanelOpen = true,
  isSidebarOpen = true,
  isMobileSidebarOpen = false,
  isMobileAgentPanelOpen = false,
  onMobileSidebarClose,
  onMobileAgentPanelClose,
  onSidebarClose,
  onAgentPanelClose,
  agentPanelToggleRef,
  sidebarToggleRef,
}: ChatLayoutProps) {
  const sidebarRef = useRef<HTMLElement>(null)
  const mobileAgentPanelRef = useRef<HTMLElement>(null)

  useEffect(() => {
    if (!isMobileSidebarOpen) return

    const sidebarElement = sidebarRef.current
    const focusableElements = sidebarElement?.querySelectorAll<HTMLElement>(
      'button:not([disabled]), input:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])',
    )
    const sidebarToggleElement = sidebarToggleRef?.current

    focusableElements?.[0]?.focus()

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onMobileSidebarClose?.()
        return
      }

      if (event.key === 'Tab' && focusableElements?.length) {
        const firstElement = focusableElements[0]
        const lastElement = focusableElements[focusableElements.length - 1]

        if (event.shiftKey && document.activeElement === firstElement) {
          event.preventDefault()
          lastElement.focus()
        } else if (!event.shiftKey && document.activeElement === lastElement) {
          event.preventDefault()
          firstElement.focus()
        }
      }
    }

    document.addEventListener('keydown', handleKeyDown)

    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      sidebarToggleElement?.focus()
    }
  }, [isMobileSidebarOpen, onMobileSidebarClose, sidebarToggleRef])

  useEffect(() => {
    if (!isMobileSidebarOpen && !isMobileAgentPanelOpen) return

    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    return () => {
      document.body.style.overflow = previousOverflow
    }
  }, [isMobileAgentPanelOpen, isMobileSidebarOpen])

  useEffect(() => {
    if (!isSidebarOpen) return

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && window.matchMedia('(min-width: 768px)').matches) {
        onSidebarClose?.()
        sidebarToggleRef?.current?.focus()
      }
    }

    document.addEventListener('keydown', handleEscape)
    return () => document.removeEventListener('keydown', handleEscape)
  }, [isSidebarOpen, onSidebarClose, sidebarToggleRef])

  useEffect(() => {
    if (!isMobileAgentPanelOpen) return

    const focusableElements = mobileAgentPanelRef.current?.querySelectorAll<HTMLElement>(
      'button:not([disabled]), input:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])',
    )
    const toggleElement = agentPanelToggleRef?.current
    focusableElements?.[0]?.focus()

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onMobileAgentPanelClose?.()
        return
      }

      if (event.key === 'Tab' && focusableElements?.length) {
        const firstElement = focusableElements[0]
        const lastElement = focusableElements[focusableElements.length - 1]

        if (event.shiftKey && document.activeElement === firstElement) {
          event.preventDefault()
          lastElement.focus()
        } else if (!event.shiftKey && document.activeElement === lastElement) {
          event.preventDefault()
          firstElement.focus()
        }
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      toggleElement?.focus()
    }
  }, [agentPanelToggleRef, isMobileAgentPanelOpen, onMobileAgentPanelClose])

  useEffect(() => {
    if (!isAgentPanelOpen) return

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && window.matchMedia('(min-width: 1280px)').matches) {
        onAgentPanelClose?.()
        agentPanelToggleRef?.current?.focus()
      }
    }

    document.addEventListener('keydown', handleEscape)
    return () => document.removeEventListener('keydown', handleEscape)
  }, [agentPanelToggleRef, isAgentPanelOpen, onAgentPanelClose])

  return (
    <div
      className="h-dvh min-h-0 overflow-hidden"
      style={{
        background: 'var(--bg-base)',
        color: 'var(--text-primary)',
        paddingTop: 'env(safe-area-inset-top)',
        paddingRight: 'env(safe-area-inset-right)',
        paddingBottom: 'max(0px, env(safe-area-inset-bottom))',
        paddingLeft: 'env(safe-area-inset-left)',
      }}
    >
      <div className="flex h-full min-h-0 w-full">
        {/* Mobile sidebar backdrop */}
        <button
          aria-label="Close navigation"
          className={`fixed inset-0 z-40 transition-opacity duration-300 md:hidden ${
            isMobileSidebarOpen
              ? 'pointer-events-auto opacity-100'
              : 'pointer-events-none opacity-0'
          }`}
          style={{
            background: 'rgba(7, 11, 20, 0.88)',
            backdropFilter: 'blur(8px)',
          }}
          onClick={onMobileSidebarClose}
          type="button"
        />

        {/* Sidebar */}
        <aside
          aria-label="Primary navigation"
          id="primary-navigation"
          inert={!isSidebarOpen && !isMobileSidebarOpen}
          ref={sidebarRef}
          className={`fixed inset-y-0 left-0 z-50 h-full w-[min(288px,88vw)] shrink-0 border-r transition-[transform,visibility,width,border-color] duration-300 ease-out md:static md:z-auto md:translate-x-0 md:visible md:overflow-hidden md:shadow-none ${
            isMobileSidebarOpen
              ? 'visible translate-x-0'
              : 'invisible -translate-x-full'
          } ${
            isSidebarOpen
              ? 'md:w-[288px]'
              : 'md:w-0 md:border-transparent'
          }`}
          style={{
            background: 'var(--bg-surface)',
            borderColor: 'var(--border-default)',
            boxShadow: isMobileSidebarOpen
              ? '4px 0 40px var(--accent-glow)'
              : undefined,
            top: 'env(safe-area-inset-top)',
            bottom: 'env(safe-area-inset-bottom)',
          }}
        >
          <div className="h-full w-[min(288px,88vw)] md:w-[288px]">{sidebar}</div>
        </aside>

        {/* Main content */}
        <main
          className="flex min-w-0 flex-1 flex-col overflow-hidden"
          style={{ background: 'var(--bg-base)' }}
        >
          {header ? <div className="h-16 shrink-0">{header}</div> : null}
          <div className="min-h-0 flex-1 overflow-hidden">{children}</div>
          {composer ? <div className="shrink-0">{composer}</div> : null}
          {mobileNavigation ? (
            <div className="shrink-0 md:hidden">{mobileNavigation}</div>
          ) : null}
        </main>

        {/* Agent panel */}
        {agentPanel ? (
          <>
            <aside
              aria-label="Live AI specialists"
              id="live-ai-specialists"
              inert={!isAgentPanelOpen}
              className={`hidden h-full shrink-0 overflow-hidden border-l transition-[width,border-color] duration-300 xl:block ${
                isAgentPanelOpen
                  ? 'w-[316px]'
                  : 'w-0 border-transparent'
              }`}
              style={{
                borderColor: 'var(--border-default)',
                background: 'var(--bg-surface)',
              }}
            >
              <div className="h-full w-[316px]">{agentPanel}</div>
            </aside>

            {/* Mobile agent panel backdrop */}
            <button
              aria-label="Close specialists panel"
              className={`fixed inset-0 z-40 transition-opacity duration-300 xl:hidden ${
                isMobileAgentPanelOpen
                  ? 'pointer-events-auto opacity-100'
                  : 'pointer-events-none opacity-0'
              }`}
              style={{
                background: 'rgba(7, 11, 20, 0.88)',
                backdropFilter: 'blur(8px)',
              }}
              onClick={onMobileAgentPanelClose}
              type="button"
            />
            <aside
              aria-label="Live AI specialists"
              id="mobile-live-ai-specialists"
              inert={!isMobileAgentPanelOpen}
              ref={mobileAgentPanelRef}
              className={`fixed inset-y-0 right-0 z-50 h-full w-[min(316px,90vw)] border-l shadow-2xl transition-[transform,visibility] duration-300 ease-out xl:hidden ${
                isMobileAgentPanelOpen
                  ? 'visible translate-x-0'
                  : 'invisible translate-x-full'
              }`}
              style={{
                borderColor: 'var(--border-default)',
                background: 'var(--bg-surface)',
                boxShadow: '-4px 0 40px var(--accent-glow)',
                top: 'env(safe-area-inset-top)',
                bottom: 'env(safe-area-inset-bottom)',
              }}
            >
              {agentPanel}
            </aside>
          </>
        ) : null}
      </div>
    </div>
  )
}
