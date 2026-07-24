import { motion } from 'framer-motion'
import type { AgentStatus as AgentStatusValue } from '../../types/agent'

interface AgentStatusProps {
  status: AgentStatusValue
  active: boolean
}

const statusLabels: Record<AgentStatusValue, string> = {
  idle: 'Idle',
  thinking: 'Thinking...',
  responding: 'Responding...',
  completed: 'Completed',
}

export function AgentStatus({ status, active }: AgentStatusProps) {
  return (
    <div className="flex items-center gap-2 text-[11px] font-semibold text-on-surface-variant">
      <motion.span
        animate={active ? { opacity: [0.7, 1, 0.7] } : undefined}
        aria-hidden="true"
        className={`size-2 rounded-full ${
          active ? 'bg-success shadow-sm shadow-success/40' : 'bg-outline/50'
        }`}
        transition={{ duration: 1.8, repeat: Number.POSITIVE_INFINITY, ease: 'easeInOut' }}
      />
      <span className={active ? 'text-success' : undefined}>
        {active ? 'Active' : statusLabels[status]}
      </span>
    </div>
  )
}
