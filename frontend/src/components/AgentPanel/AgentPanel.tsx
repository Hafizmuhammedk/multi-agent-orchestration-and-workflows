import { MotionConfig } from 'framer-motion'
import { Sparkles, X } from 'lucide-react'
import type { AgentActivity, LiveAgent, RoutingPhase } from '../../types/agent'
import { ActivityTimeline } from './ActivityTimeline'
import { AgentCard } from './AgentCard'

interface AgentPanelProps {
  agents: LiveAgent[]
  activeAgentId: string | null
  activities: AgentActivity[]
  phase: RoutingPhase
  onClose?: () => void
}

export function AgentPanel({
  agents,
  activeAgentId,
  activities,
  phase,
  onClose,
}: AgentPanelProps) {
  return (
    <MotionConfig reducedMotion="user">
      <div className="flex h-full flex-col bg-surface-container-lowest">
        <div className="flex items-start gap-3 border-b border-outline-variant/40 px-5 py-5">
          <div className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary-container/25 text-primary">
            <Sparkles aria-hidden="true" className="size-4" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="font-heading text-base font-bold text-on-surface">
              Live AI Specialists
            </h2>
            <p className="mt-1 text-[11px] leading-relaxed text-on-surface-variant/60">
              The AI system automatically selects the best specialist for every question.
            </p>
          </div>
          {onClose ? (
            <button
              aria-label="Close specialists panel"
              className="flex size-8 shrink-0 items-center justify-center rounded-lg text-on-surface-variant transition-colors hover:bg-surface-container-high hover:text-on-surface lg:hidden"
              onClick={onClose}
              type="button"
            >
              <X aria-hidden="true" className="size-4" />
            </button>
          ) : null}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-5 [scrollbar-color:#2b2f3a_transparent] [scrollbar-width:thin]">
          {phase === 'analyzing' ? (
            <div className="mb-3 flex items-center gap-2 rounded-xl border border-primary/20 bg-primary-container/10 px-3 py-2 text-xs text-primary">
              <span className="size-1.5 animate-pulse rounded-full bg-primary" />
              Analyzing request...
            </div>
          ) : null}

          <div className="space-y-3">
            {agents.map((agent) => (
              <AgentCard
                active={agent.id === activeAgentId}
                agent={agent}
                key={agent.id}
              />
            ))}
          </div>

          <ActivityTimeline activities={activities} />
        </div>
      </div>
    </MotionConfig>
  )
}
