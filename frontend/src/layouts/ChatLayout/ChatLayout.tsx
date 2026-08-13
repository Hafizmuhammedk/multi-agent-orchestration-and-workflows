import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react'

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

const EASE_CURVE = [0.76, 0, 0.24, 1] as const

const MENU_SLIDE_ANIMATION = {
  initial: { x: 'calc(-100% - 100px)' },
  enter: { x: '0', transition: { duration: 0.8, ease: EASE_CURVE } },
  exit: {
    x: 'calc(-100% - 100px)',
    transition: { duration: 0.8, ease: EASE_CURVE },
  },
}

function SidebarCurve() {
  const [height, setHeight] = useState<number>(() =>
    typeof window !== 'undefined' ? window.innerHeight : 800,
  )

  useEffect(() => {
    const handleResize = () => setHeight(window.innerHeight)
    window.addEventListener('resize', handleResize)
    return () => window.removeEventListener('resize', handleResize)
  }, [])

  const initialPath = `M0 0 L0 0 L0 ${height} L0 ${height} Q100 ${height / 2} 0 0`
  const targetPath = `M0 0 L0 0 L0 ${height} L0 ${height} Q0 ${height / 2} 0 0`

  const curveVariants = {
    initial: { d: initialPath },
    enter: {
      d: targetPath,
      transition: { duration: 0.8, ease: EASE_CURVE },
    },
    exit: {
      d: initialPath,
      transition: { duration: 0.8, ease: EASE_CURVE },
    },
  }

  return (
    <svg
      className="absolute top-0 -right-[99px] h-full w-[100px] pointer-events-none stroke-none z-50 overflow-visible"
      style={{ fill: 'var(--bg-surface)' }}
    >
      <motion.path
        animate="enter"
        exit="exit"
        initial="initial"
        variants={curveVariants}
      />
    </svg>
  )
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
      <div className="flex h-full min-h-0 w-full relative">
        {/* Mobile sidebar backdrop */}
        <AnimatePresence>
          {isMobileSidebarOpen && (
            <motion.button
              aria-label="Close navigation"
              animate={{ opacity: 1 }}
              className="fixed inset-0 z-40 md:hidden"
              exit={{ opacity: 0 }}
              initial={{ opacity: 0 }}
              onClick={onMobileSidebarClose}
              style={{
                background: 'rgba(7, 11, 20, 0.88)',
                backdropFilter: 'blur(8px)',
              }}
              transition={{ duration: 0.3 }}
              type="button"
            />
          )}
        </AnimatePresence>

        {/* Desktop Sidebar Container Wrapper */}
        <div
          className={`hidden md:block shrink-0 relative transition-[width] duration-700 ease-[cubic-bezier(0.76,0,0.24,1)] ${
            isSidebarOpen ? 'w-[288px]' : 'w-0'
          }`}
        >
          <AnimatePresence mode="wait">
            {isSidebarOpen && (
              <motion.aside
                key="desktop-sidebar"
                aria-label="Primary navigation"
                id="primary-navigation"
                inert={!isSidebarOpen}
                ref={sidebarRef}
                animate="enter"
                exit="exit"
                initial="initial"
                variants={MENU_SLIDE_ANIMATION}
                className="fixed inset-y-0 left-0 z-40 h-full w-[288px] border-r shadow-2xl"
                style={{
                  background: 'var(--bg-surface)',
                  borderColor: 'var(--border-default)',
                  top: 'env(safe-area-inset-top)',
                  bottom: 'env(safe-area-inset-bottom)',
                }}
              >
                <div className="h-full w-[288px]">{sidebar}</div>
                <SidebarCurve />
              </motion.aside>
            )}
          </AnimatePresence>
        </div>

        {/* Mobile Sidebar Overlay */}
        <AnimatePresence mode="wait">
          {isMobileSidebarOpen && (
            <motion.aside
              key="mobile-sidebar"
              aria-label="Primary navigation"
              id="mobile-primary-navigation"
              inert={!isMobileSidebarOpen}
              ref={sidebarRef}
              animate="enter"
              exit="exit"
              initial="initial"
              variants={MENU_SLIDE_ANIMATION}
              className="fixed inset-y-0 left-0 z-50 h-full w-[min(288px,88vw)] border-r shadow-2xl md:hidden"
              style={{
                background: 'var(--bg-surface)',
                borderColor: 'var(--border-default)',
                boxShadow: '4px 0 40px var(--accent-glow)',
                top: 'env(safe-area-inset-top)',
                bottom: 'env(safe-area-inset-bottom)',
              }}
            >
              <div className="h-full w-[min(288px,88vw)]">{sidebar}</div>
              <SidebarCurve />
            </motion.aside>
          )}
        </AnimatePresence>

        {/* Main content */}
        <main
          className="flex min-w-0 flex-1 flex-col overflow-hidden relative"
          style={{ background: 'var(--bg-base)' }}
        >
          {header ? (
            <div className="absolute top-0 left-0 right-0 h-16 z-30 pointer-events-none">
              <div className="pointer-events-auto h-full w-full">
                {header}
              </div>
            </div>
          ) : null}
          <div className="h-full w-full min-h-0 flex-1 relative">{children}</div>
          {composer ? (
            <div className="absolute bottom-0 left-0 right-0 z-20 pointer-events-none">
              <div className="pointer-events-auto">
                {composer}
              </div>
            </div>
          ) : null}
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
              className={`hidden h-full shrink-0 overflow-hidden border-l transition-[width,border-color,opacity] duration-500 ease-[cubic-bezier(0.76,0,0.24,1)] xl:block ${
                isAgentPanelOpen
                  ? 'w-[316px] opacity-100'
                  : 'w-0 border-transparent opacity-0'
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
