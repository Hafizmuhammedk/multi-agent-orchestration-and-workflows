import { AnimatePresence, motion } from 'framer-motion'
import { BookOpen, DollarSign, FileText } from 'lucide-react'
import { useEffect, useRef } from 'react'
import type { Agent } from '../../types/chat'
import { specialistDefinitions } from '../../types/agent'

interface AgentPickerMenuProps {
  isOpen: boolean
  hasPdf: boolean
  onSelect: (agent: Agent) => void
  onClose: () => void
}

const agentIcons: Record<string, React.ComponentType<{ className?: string; style?: React.CSSProperties }>> = {
  'course-advisor': BookOpen,
  'financial-manager': DollarSign,
  'web-mentor': FileText,
}

const agentColors: Record<string, { bg: string; border: string; icon: string; glow: string }> = {
  'course-advisor': {
    bg: 'rgba(99, 102, 241, 0.08)',
    border: 'rgba(99, 102, 241, 0.25)',
    icon: '#818cf8',
    glow: 'rgba(99,102,241,0.15)',
  },
  'financial-manager': {
    bg: 'rgba(16, 185, 129, 0.08)',
    border: 'rgba(16, 185, 129, 0.25)',
    icon: '#34d399',
    glow: 'rgba(16,185,129,0.15)',
  },
  'web-mentor': {
    bg: 'rgba(245, 158, 11, 0.08)',
    border: 'rgba(245, 158, 11, 0.25)',
    icon: '#fbbf24',
    glow: 'rgba(245,158,11,0.15)',
  },
}

export function AgentPickerMenu({ isOpen, hasPdf, onSelect, onClose }: AgentPickerMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null)
  const agents = specialistDefinitions.filter(
    (agent) => agent.id !== 'web-mentor' || hasPdf,
  )

  // Close on outside click
  useEffect(() => {
    if (!isOpen) return
    const handleClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose()
      }
    }
    document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [isOpen, onClose])

  // Keyboard navigation
  useEffect(() => {
    if (!isOpen) return
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
      }
    }
    document.addEventListener('keydown', handleKey)
    return () => document.removeEventListener('keydown', handleKey)
  }, [isOpen, onClose])

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          ref={menuRef}
          key="agent-picker"
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 6, scale: 0.97 }}
          initial={{ opacity: 0, y: 6, scale: 0.97 }}
          transition={{ duration: 0.18, ease: [0.23, 1, 0.32, 1] }}
          className="absolute bottom-full left-0 right-0 mb-2 z-50"
          role="listbox"
          aria-label="Select an AI agent"
        >
          <div
            className="mx-auto w-full max-w-[700px] sm:max-w-[720px] rounded-2xl overflow-hidden shadow-2xl"
            style={{
              background: 'var(--bg-surface)',
              border: '1px solid var(--border-default)',
              boxShadow: '0 -4px 40px rgba(0,0,0,0.3), 0 0 0 1px var(--border-subtle)',
            }}
          >
            {/* Header */}
            <div
              className="flex items-center gap-2 px-4 py-2.5 border-b"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <span
                className="text-[11px] font-semibold uppercase tracking-wider"
                style={{ color: 'var(--text-muted)' }}
              >
                Choose an agent
              </span>
              <span
                className="ml-auto text-[11px] rounded px-1.5 py-0.5"
                style={{
                  background: 'var(--bg-container-high)',
                  color: 'var(--text-muted)',
                  fontFamily: 'monospace',
                }}
              >
                Esc to close
              </span>
            </div>

            {/* Agent list */}
            <div className="p-2 flex flex-col gap-1">
              {agents.map((agent) => {
                const Icon = agentIcons[agent.id] ?? BookOpen
                const colors = agentColors[agent.id] ?? agentColors['course-advisor']
                return (
                  <button
                    key={agent.id}
                    className="group flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-all duration-150"
                    onClick={() => onSelect(agent)}
                    role="option"
                    style={{ background: 'transparent' }}
                    onMouseEnter={(e) => {
                      (e.currentTarget as HTMLElement).style.background = colors.bg
                      ;(e.currentTarget as HTMLElement).style.boxShadow = `0 0 0 1px ${colors.border}`
                    }}
                    onMouseLeave={(e) => {
                      (e.currentTarget as HTMLElement).style.background = 'transparent'
                      ;(e.currentTarget as HTMLElement).style.boxShadow = 'none'
                    }}
                    type="button"
                  >
                    {/* Icon */}
                    <div
                      className="flex size-9 shrink-0 items-center justify-center rounded-lg transition-all duration-150"
                      style={{
                        background: colors.bg,
                        border: `1px solid ${colors.border}`,
                      }}
                    >
                      <Icon className="size-4" style={{ color: colors.icon }} />
                    </div>

                    {/* Info */}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span
                          className="text-sm font-semibold"
                          style={{ color: 'var(--text-primary)' }}
                        >
                          {agent.name}
                        </span>
                        <span
                          className="text-[10px] rounded-full px-2 py-0.5 font-medium"
                          style={{
                            background: colors.bg,
                            color: colors.icon,
                            border: `1px solid ${colors.border}`,
                          }}
                        >
                          {agent.role}
                        </span>
                      </div>
                      <p
                        className="mt-0.5 text-[11px] truncate"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        {(agent as any).handles?.join(' · ') ?? ''}
                      </p>
                    </div>

                    {/* Arrow indicator */}
                    <span
                      className="shrink-0 text-xs opacity-0 transition-opacity group-hover:opacity-100"
                      style={{ color: colors.icon }}
                    >
                      ↵
                    </span>
                  </button>
                )
              })}
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
