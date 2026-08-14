import { AnimatePresence, motion } from 'framer-motion'
import { Moon, Sun } from 'lucide-react'
import type { Ref } from 'react'
import { AIBrainIcon } from '../icons/AIBrainIcon'
import { SidebarTrigger } from '../Sidebar'
import { useTheme } from '../../contexts/useTheme'

export type SpecialistStatus =
  | 'online'
  | 'connecting'
  | 'offline'
  | 'analyzing'
  | 'thinking'
  | 'responding'
  | 'completed'

export interface CurrentSpecialist {
  name: string
  role: string
}

export interface ChatHeaderProps {
  specialist: CurrentSpecialist
  status?: SpecialistStatus
  isSidebarOpen?: boolean
  onToggleSidebar?: () => void
  sidebarToggleRef?: Ref<HTMLButtonElement>
}

interface StatusConfig {
  label: string
  dotClass: string
  textColor: string
  borderColor: string
  bgColor: string
}

const statusMap: Record<SpecialistStatus, StatusConfig> = {
  online: {
    label: 'Online',
    dotClass: 'blink-green',
    textColor: 'var(--green-bright)',
    borderColor: 'rgba(52,211,153,0.25)',
    bgColor: 'rgba(52,211,153,0.07)',
  },
  connecting: {
    label: 'Connecting',
    dotClass: 'blink-gold',
    textColor: 'var(--amber-bright)',
    borderColor: 'var(--accent-border)',
    bgColor: 'var(--accent-bg)',
  },
  offline: {
    label: 'Offline',
    dotClass: '',
    textColor: 'var(--text-secondary)',
    borderColor: 'var(--border-subtle)',
    bgColor: 'var(--bg-container-high)',
  },
  analyzing: {
    label: 'Analyzing',
    dotClass: 'blink-gold',
    textColor: 'var(--accent-bright)',
    borderColor: 'var(--border-default)',
    bgColor: 'var(--accent-bg)',
  },
  thinking: {
    label: 'Thinking',
    dotClass: 'blink-gold',
    textColor: 'var(--amber-bright)',
    borderColor: 'var(--accent-border)',
    bgColor: 'var(--accent-bg)',
  },
  responding: {
    label: 'Responding',
    dotClass: 'blink-green',
    textColor: 'var(--green-bright)',
    borderColor: 'rgba(52,211,153,0.25)',
    bgColor: 'rgba(52,211,153,0.07)',
  },
  completed: {
    label: 'Completed',
    dotClass: '',
    textColor: 'var(--accent-bright)',
    borderColor: 'var(--accent-border)',
    bgColor: 'var(--accent-bg)',
  },
}

export function ChatHeader({
  specialist,
  status = 'online',
  isSidebarOpen = true,
  onToggleSidebar,
  sidebarToggleRef,
}: ChatHeaderProps) {
  const { theme, toggleTheme } = useTheme()
  const cfg = statusMap[status]

  return (
    <header
      className="flex h-full min-w-0 items-center gap-3 px-3 sm:px-4 md:px-5"
      style={{
        background: 'transparent',
      }}
    >
      {onToggleSidebar ? (
        <SidebarTrigger
          buttonRef={sidebarToggleRef}
          controls="primary-navigation"
          isOpen={isSidebarOpen}
          onClick={onToggleSidebar}
        />
      ) : null}

      <div className="flex min-w-0 flex-1 items-center gap-3">
        {/* AI logo icon — shown when sidebar is closed */}
        <AnimatePresence>
          {!isSidebarOpen && (
            <motion.div
              key="header-ai-icon"
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.85 }}
              initial={{ opacity: 0, scale: 0.85 }}
              transition={{ duration: 0.25, ease: [0.23, 1, 0.32, 1] }}
              className="hidden size-9 shrink-0 items-center justify-center rounded-xl sm:flex"
              style={{
                background: 'linear-gradient(145deg, #1e2d4a 0%, #0f1a30 100%)',
                border: '1px solid var(--border-default)',
                boxShadow: '0 0 16px var(--accent-glow), inset 0 1px 0 rgba(255,255,255,0.06)',
              }}
            >
              <AIBrainIcon size={18} style={{ color: 'var(--brand-icon)' }} />
            </motion.div>
          )}
        </AnimatePresence>

        {/* Title block — smoothly fades in when sidebar is closed */}
        <AnimatePresence>
          {!isSidebarOpen && (
            <motion.div
              key="header-title"
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -8 }}
              initial={{ opacity: 0, x: -8 }}
              transition={{ duration: 0.3, ease: [0.23, 1, 0.32, 1] }}
              className="min-w-0"
            >
              <p
                className="truncate font-sans text-sm font-semibold leading-tight sm:text-base"
                style={{ color: 'var(--text-primary)' }}
              >
                AI Assistant
              </p>
              <div className="flex min-w-0 items-center gap-1.5 text-[11px] leading-tight sm:text-xs">
                <span
                  className="truncate font-semibold"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {specialist.name}
                </span>
                <span aria-hidden="true" style={{ color: 'var(--text-muted)', opacity: 0.6 }}>·</span>
                <span className="truncate" style={{ color: 'var(--text-secondary)' }}>
                  {specialist.role}
                </span>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Status badge */}
      <div
        aria-label={`Specialist status: ${cfg.label}`}
        className="flex shrink-0 items-center gap-2 rounded-full border px-2.5 py-1.5 text-xs font-medium"
        style={{
          background: cfg.bgColor,
          borderColor: cfg.borderColor,
          color: cfg.textColor,
        }}
      >
        <span
          aria-hidden="true"
          className={cfg.dotClass}
          style={{
            display: 'inline-block',
            width: 7,
            height: 7,
            borderRadius: '50%',
            background: cfg.textColor,
            flexShrink: 0,
          }}
        />
        <span className="header-status-label">{cfg.label}</span>
      </div>

      {/* Dark / Light toggle */}
      <button
        id="theme-toggle-btn"
        aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
        className="flex size-9 shrink-0 items-center justify-center rounded-xl transition-all duration-200 cursor-pointer"
        onClick={(e) => toggleTheme(e)}
        style={{
          background: 'transparent',
          border: '1px solid transparent',
          color: 'var(--text-secondary)',
        }}
        onMouseEnter={(e) => {
          (e.currentTarget as HTMLElement).style.borderColor = 'var(--border-default)'
          ;(e.currentTarget as HTMLElement).style.color = 'var(--brand-icon)'
          ;(e.currentTarget as HTMLElement).style.background = 'var(--bg-container)'
        }}
        onMouseLeave={(e) => {
          (e.currentTarget as HTMLElement).style.borderColor = 'transparent'
          ;(e.currentTarget as HTMLElement).style.color = 'var(--text-secondary)'
          ;(e.currentTarget as HTMLElement).style.background = 'transparent'
        }}
        type="button"
      >
        {theme === 'dark' ? (
          <Sun aria-hidden="true" className="size-4" />
        ) : (
          <Moon aria-hidden="true" className="size-4" />
        )}
      </button>
    </header>
  )
}
