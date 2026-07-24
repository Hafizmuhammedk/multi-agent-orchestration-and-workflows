import { motion } from 'framer-motion'
import type { LiveAgent } from '../../types/agent'
import { AgentStatus } from './AgentStatus'

interface AgentCardProps {
  agent: LiveAgent
  active: boolean
}

const accentStyles = {
  purple: {
    avatar: 'from-violet-500 to-fuchsia-600 shadow-violet-500/25',
    border: 'border-violet-400/70 shadow-violet-500/15',
    glow: 'from-violet-500/14 via-fuchsia-500/5 to-transparent',
  },
  blue: {
    avatar: 'from-blue-400 to-indigo-600 shadow-blue-500/25',
    border: 'border-blue-400/70 shadow-blue-500/15',
    glow: 'from-blue-500/14 via-indigo-500/5 to-transparent',
  },
  green: {
    avatar: 'from-emerald-400 to-teal-600 shadow-emerald-500/25',
    border: 'border-emerald-400/70 shadow-emerald-500/15',
    glow: 'from-emerald-500/14 via-teal-500/5 to-transparent',
  },
}

export function AgentCard({ agent, active }: AgentCardProps) {
  const accent = accentStyles[agent.accent]

  return (
    <motion.article
      animate={{ opacity: active ? 1 : 0.64, scale: active ? 1.015 : 1 }}
      className={`relative overflow-hidden rounded-2xl border bg-surface-container-low p-4 transition-colors ${
        active
          ? `${accent.border} shadow-xl`
          : 'border-outline-variant/45 shadow-sm'
      }`}
      layout
      transition={{ duration: 0.3, ease: 'easeOut' }}
    >
      {active ? (
        <motion.div
          animate={{ opacity: [0.55, 1, 0.55], x: ['-8%', '8%', '-8%'] }}
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 bg-gradient-to-br ${accent.glow}`}
          transition={{ duration: 5, repeat: Number.POSITIVE_INFINITY, ease: 'easeInOut' }}
        />
      ) : null}

      <div className="relative flex items-start gap-3">
        <div
          className={`flex size-11 shrink-0 items-center justify-center rounded-full bg-gradient-to-br text-sm font-bold text-white shadow-lg ${accent.avatar}`}
        >
          {agent.initial}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h3 className="truncate font-heading text-sm font-bold text-on-surface">
                {agent.name}
              </h3>
              <p className="mt-0.5 truncate text-xs text-on-surface-variant/70">
                {agent.role}
              </p>
            </div>
            <AgentStatus active={active} status={agent.status} />
          </div>

          <div className="mt-3 flex flex-wrap gap-1.5">
            {agent.handles.map((item) => (
              <span
                className="rounded-md border border-outline-variant/30 bg-surface-container-high/65 px-1.5 py-1 text-[10px] leading-none text-on-surface-variant/75"
                key={item}
              >
                {item}
              </span>
            ))}
          </div>
        </div>
      </div>
    </motion.article>
  )
}
