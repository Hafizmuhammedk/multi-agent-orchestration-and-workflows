import { X } from 'lucide-react'
import type { AgentActivity, LiveAgent, RoutingPhase } from '../../types/agent'
import { AIBrainIcon } from '../icons/AIBrainIcon'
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
    <div
      className="flex h-full flex-col"
      style={{ background: 'var(--bg-surface)', borderLeft: '1px solid var(--border-default)' }}
    >
      {/* Panel header */}
      <div
        className="flex items-start gap-3 px-5 py-5"
        style={{ borderBottom: '1px solid var(--border-default)' }}
      >
        <div
          className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg"
          style={{
            background: 'var(--accent-bg)',
            border: '1px solid var(--border-default)',
          }}
        >
          <AIBrainIcon size={16} style={{ color: 'var(--brand-icon)' }} />
        </div>
        <div className="min-w-0 flex-1">
          <h2
            className="font-heading text-base font-bold"
            style={{ color: 'var(--text-primary)' }}
          >
            Live AI Specialists
          </h2>
          <p
            className="mt-1 text-[11px] leading-relaxed"
            style={{ color: 'var(--text-muted)' }}
          >
            The AI system automatically selects the best specialist for every question.
          </p>
        </div>
        {onClose ? (
          <button
            aria-label="Close specialists panel"
            className="flex size-8 shrink-0 items-center justify-center rounded-lg transition-colors lg:hidden"
            onClick={onClose}
            style={{ color: 'var(--text-secondary)' }}
            onMouseEnter={(e) => {
              (e.currentTarget as HTMLElement).style.background = 'var(--bg-container-high)'
              ;(e.currentTarget as HTMLElement).style.color = 'var(--text-primary)'
            }}
            onMouseLeave={(e) => {
              (e.currentTarget as HTMLElement).style.background = ''
              ;(e.currentTarget as HTMLElement).style.color = 'var(--text-secondary)'
            }}
            type="button"
          >
            <X aria-hidden="true" className="size-4" />
          </button>
        ) : null}
      </div>

      {/* Scrollable agent list */}
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-5">
        {phase === 'analyzing' ? (
          <div
            className="mb-4 flex items-center gap-2 rounded-xl px-3 py-2.5 text-xs"
            style={{
              background: 'var(--accent-bg)',
              border: '1px solid var(--border-default)',
              color: 'var(--accent-bright)',
            }}
          >
            <span
              className="blink-gold"
              style={{
                display: 'inline-block',
                width: 6,
                height: 6,
                borderRadius: '50%',
                background: 'var(--accent-main)',
                flexShrink: 0,
              }}
            />
            Analyzing request...
          </div>
        ) : null}

        <div className="space-y-3">
          {agents.map((agent) => (
            <AgentCard
              active={agent.id === activeAgentId}
              agent={agent}
              key={agent.id}
              phase={phase}
            />
          ))}
        </div>

        <ActivityTimeline activities={activities} />
      </div>
    </div>
  )
}
