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
    if (!isMobileSidebarOpen) {
      return
    }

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
      if (event.key === 'Escape' && window.matchMedia('(min-width: 1024px)').matches) {
        onAgentPanelClose?.()
        agentPanelToggleRef?.current?.focus()
      }
    }

    document.addEventListener('keydown', handleEscape)
    return () => document.removeEventListener('keydown', handleEscape)
  }, [agentPanelToggleRef, isAgentPanelOpen, onAgentPanelClose])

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
          id="primary-navigation"
          inert={!isSidebarOpen && !isMobileSidebarOpen}
          ref={sidebarRef}
          className={`fixed inset-y-0 left-0 z-50 h-full w-[min(280px,85vw)] shrink-0 border-r border-outline-variant bg-surface-container-lowest shadow-xl transition-[transform,visibility] duration-300 ease-out md:static md:z-auto md:translate-x-0 md:visible md:overflow-hidden md:shadow-none md:transition-[width,border-color] ${
            isMobileSidebarOpen
              ? 'visible translate-x-0'
              : 'invisible -translate-x-full'
          } ${
            isSidebarOpen
              ? 'md:w-[280px]'
              : 'md:w-0 md:border-transparent'
          }`}
        >
          <div className="h-full w-[min(280px,85vw)] md:w-[280px]">{sidebar}</div>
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
              id="live-ai-specialists"
              inert={!isAgentPanelOpen}
              className={`hidden h-full shrink-0 overflow-hidden border-l bg-surface-container-lowest transition-[width,border-color] duration-300 lg:block ${
                isAgentPanelOpen
                  ? 'w-[320px] border-outline-variant'
                  : 'w-0 border-transparent'
              }`}
            >
              <div className="h-full w-[320px]">{agentPanel}</div>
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
              id="mobile-live-ai-specialists"
              inert={!isMobileAgentPanelOpen}
              ref={mobileAgentPanelRef}
              className={`fixed inset-y-0 right-0 z-50 h-full w-[min(320px,88vw)] border-l border-outline-variant bg-surface-container-lowest shadow-xl transition-[transform,visibility] duration-300 ease-out lg:hidden ${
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
