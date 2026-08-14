import { AnimatePresence, motion } from 'framer-motion'
import { BookOpen, DollarSign, FileText } from 'lucide-react'
import { useEffect, useMemo, useRef } from 'react'
import type { Agent } from '../../types/chat'
import { specialistDefinitions } from '../../types/agent'

interface AgentPickerMenuProps {
  isOpen: boolean
  hasPdf: boolean
  query?: string
  selectedIndex?: number
  onSelect: (agent: Agent) => void
  onClose: () => void
  onHoverIndex?: (index: number) => void
}

const agentIcons: Record<string, React.ComponentType<{ className?: string; style?: React.CSSProperties }>> = {
  'course-advisor': BookOpen,
  'financial-manager': DollarSign,
  'web-mentor': FileText,
}

const agentColors: Record<string, { bg: string; border: string; icon: string; glow: string; activeBg: string }> = {
  'course-advisor': {
    bg: 'rgba(99, 102, 241, 0.08)',
    border: 'rgba(99, 102, 241, 0.25)',
    icon: '#818cf8',
    glow: 'rgba(99,102,241,0.2)',
    activeBg: 'rgba(99, 102, 241, 0.16)',
  },
  'financial-manager': {
    bg: 'rgba(16, 185, 129, 0.08)',
    border: 'rgba(16, 185, 129, 0.25)',
    icon: '#34d399',
    glow: 'rgba(16,185,129,0.2)',
    activeBg: 'rgba(16, 185, 129, 0.16)',
  },
  'web-mentor': {
    bg: 'rgba(245, 158, 11, 0.08)',
    border: 'rgba(245, 158, 11, 0.25)',
    icon: '#fbbf24',
    glow: 'rgba(245,158,11,0.2)',
    activeBg: 'rgba(245, 158, 11, 0.16)',
  },
}

export function AgentPickerMenu({
  isOpen,
  hasPdf,
  query = '',
  selectedIndex = 0,
  onSelect,
  onClose,
  onHoverIndex,
}: AgentPickerMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null)
  
  const baseAgents = specialistDefinitions.filter(
    (agent) => agent.id !== 'web-mentor' || hasPdf,
  )

  const filteredAgents = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return baseAgents
    return baseAgents.filter((agent) => {
      const nameMatch = agent.name.toLowerCase().includes(q)
      const roleMatch = agent.role.toLowerCase().includes(q)
      const idMatch = agent.id.toLowerCase().includes(q)
      const handlesMatch = (agent as any).handles?.some((h: string) =>
        h.toLowerCase().includes(q),
      )
      return nameMatch || roleMatch || idMatch || handlesMatch
    })
  }, [baseAgents, query])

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
          className="absolute bottom-full left-0 right-0 mb-2.5 z-50"
          role="listbox"
          aria-label="Select an AI agent"
        >
          <div
            className="mx-auto w-full max-w-[700px] sm:max-w-[620px] rounded-2xl overflow-hidden shadow-2xl"
            style={{
              background: 'var(--bg-surface)',
              border: '1px solid var(--border-default)',
              boxShadow: '0 -8px 32px rgba(0,0,0,0.45), 0 0 0 1px var(--border-subtle)',
            }}
          >
            {/* Header */}
            <div
              className="flex items-center justify-between gap-2 px-4 py-2.5 border-b"
              style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-container-low)' }}
            >
              <div className="flex items-center gap-2">
                <span
                  className="text-[11px] font-semibold uppercase tracking-wider"
                  style={{ color: 'var(--text-muted)' }}
                >
                  Choose an agent
                </span>
                {query ? (
                  <span
                    className="text-[11px] px-1.5 py-0.2 rounded font-mono"
                    style={{ background: 'var(--bg-container)', color: 'var(--accent-bright)' }}
                  >
                    /{query}
                  </span>
                ) : null}
              </div>
              <span
                className="text-[10px] rounded px-2 py-0.5"
                style={{
                  background: 'var(--bg-container)',
                  color: 'var(--text-muted)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                ↑ / ↓ to navigate · ↵ to select · Esc
              </span>
            </div>

            {/* Agent list */}
            <div className="p-2 flex flex-col gap-1 max-h-64 overflow-y-auto">
              {filteredAgents.length === 0 ? (
                <div className="px-4 py-6 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                  No agent matching &quot;/{query}&quot; found
                </div>
              ) : (
                filteredAgents.map((agent, index) => {
                  const Icon = agentIcons[agent.id] ?? BookOpen
                  const colors = agentColors[agent.id] ?? agentColors['course-advisor']
                  const isSelected = index === selectedIndex

                  return (
                    <button
                      key={agent.id}
                      className="group flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-all duration-150 cursor-pointer"
                      onClick={() => onSelect(agent)}
                      onMouseEnter={() => onHoverIndex?.(index)}
                      role="option"
                      aria-selected={isSelected}
                      style={{
                        background: isSelected ? colors.activeBg : 'transparent',
                        boxShadow: isSelected ? `0 0 0 1px ${colors.border}, 0 0 16px ${colors.glow}` : 'none',
                      }}
                      type="button"
                    >
                      {/* Icon */}
                      <div
                        className="flex size-9 shrink-0 items-center justify-center rounded-lg transition-all duration-150"
                        style={{
                          background: colors.bg,
                          border: `1px solid ${colors.border}`,
                          transform: isSelected ? 'scale(1.05)' : 'scale(1)',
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

                      {/* Select / Enter badge */}
                      <span
                        className={`shrink-0 text-xs px-1.5 py-0.5 rounded font-mono transition-opacity ${
                          isSelected ? 'opacity-100' : 'opacity-0 group-hover:opacity-60'
                        }`}
                        style={{
                          color: colors.icon,
                          background: colors.bg,
                          border: `1px solid ${colors.border}`,
                        }}
                      >
                        ↵ Select
                      </span>
                    </button>
                  )
                })
              )}
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
