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
        animate={active && status !== 'completed' ? { opacity: [0.45, 1, 0.45], scale: [1, 1.25, 1] } : undefined}
        aria-hidden="true"
        className={`size-2 rounded-full ${
          status === 'completed'
            ? 'bg-emerald-400'
            : active
              ? 'bg-primary'
              : 'bg-outline/50'
        }`}
        transition={{ duration: 1.6, repeat: Number.POSITIVE_INFINITY, ease: 'easeInOut' }}
      />
      <span>{statusLabels[status]}</span>
    </div>
  )
}
