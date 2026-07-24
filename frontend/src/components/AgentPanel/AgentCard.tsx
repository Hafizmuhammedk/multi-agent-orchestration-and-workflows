import { motion } from 'framer-motion'
import type { LiveAgent } from '../../types/agent'
import { AgentStatus } from './AgentStatus'

interface AgentCardProps {
  agent: LiveAgent
  active: boolean
}

export function AgentCard({ agent, active }: AgentCardProps) {
  return (
    <motion.article
      animate={{ opacity: active ? 1 : 0.72, y: active ? -1 : 0 }}
      className={`relative overflow-hidden rounded-xl border border-l-2 bg-surface-container p-4 transition-[background-color,border-color,box-shadow] duration-300 ${
        active
          ? 'border-success/40 border-l-success bg-surface-container-high shadow-lg shadow-success/5'
          : 'border-outline-variant border-l-outline-variant shadow-sm'
      }`}
      layout
      transition={{ duration: 0.3, ease: 'easeOut' }}
    >
      <div className="relative flex items-start gap-3">
        <div
          className="flex size-11 shrink-0 items-center justify-center rounded-full border border-outline-variant bg-surface-container-high text-sm font-bold text-on-surface shadow-sm"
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
