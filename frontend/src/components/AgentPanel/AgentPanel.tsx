import { FileUp, X } from 'lucide-react'
import type { AgentActivity, LiveAgent, RoutingPhase } from '../../types/agent'
import { AIBrainIcon } from '../icons/AIBrainIcon'
import { ActivityTimeline } from './ActivityTimeline'
import { AgentCard } from './AgentCard'
import type { AgentVisualState } from './AgentStatus'

interface AgentPanelProps {
  agents: LiveAgent[]
  activeAgentId: string | null
  activities: AgentActivity[]
  phase: RoutingPhase
  isEthanUploading?: boolean
  visibleAgentIds?: string[]
  onClose?: () => void
}

export function AgentPanel({
  agents,
  activeAgentId,
  activities,
  phase,
  isEthanUploading = false,
  visibleAgentIds,
  onClose,
}: AgentPanelProps) {
  const panelState: AgentVisualState =
    phase === 'completed'
      ? 'completed'
      : phase === 'analyzing' || phase === 'thinking' || phase === 'responding'
        ? 'active'
        : 'idle'

  return (
    <div
      className="agent-state-scope flex h-full flex-col"
      data-agent-state={panelState}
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
            background: 'var(--agent-state-glow)',
            border: '1px solid var(--agent-state-border)',
            transition: 'all 280ms ease',
          }}
        >
          <AIBrainIcon
            size={16}
            style={{
              color: 'var(--agent-state-icon)',
              transition: 'color 280ms ease',
            }}
          />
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
        {isEthanUploading ? (
          <div
            className="mb-4 flex items-center gap-2 rounded-xl px-3 py-2.5 text-xs"
            style={{
              background: 'rgba(251, 191, 36, 0.08)',
              border: '1px solid rgba(251, 191, 36, 0.25)',
              color: 'rgba(251, 191, 36, 0.9)',
            }}
          >
            <FileUp
              className="size-3.5 shrink-0"
              style={{ flexShrink: 0 }}
            />
            <span className="flex-1">Indexing PDF for Ethan...</span>
            <span
              className="agent-active-pulse"
              style={{
                display: 'inline-block',
                width: 6,
                height: 6,
                borderRadius: '50%',
                background: 'rgba(251, 191, 36, 0.9)',
                flexShrink: 0,
              }}
            />
          </div>
        ) : phase === 'analyzing' ? (
          <div
            className="mb-4 flex items-center gap-2 rounded-xl px-3 py-2.5 text-xs"
            style={{
              background: 'var(--agent-active-bg)',
              border: '1px solid var(--agent-active-border)',
              color: 'var(--agent-active-color)',
            }}
          >
            <span
              className="agent-active-pulse"
              style={{
                display: 'inline-block',
                width: 6,
                height: 6,
                borderRadius: '50%',
                background: 'var(--agent-active-color)',
                flexShrink: 0,
              }}
            />
            Analyzing request...
          </div>
        ) : null}

        <div className="space-y-3">
          {agents.map((agent) => {
            const isVisible = visibleAgentIds
              ? visibleAgentIds.includes(agent.id)
              : true

            return (
              <div
                key={agent.id}
                style={{ display: isVisible ? 'block' : 'none' }}
              >
                <AgentCard
                  active={agent.id === activeAgentId}
                  agent={agent}
                  phase={phase}
                />
              </div>
            )
          })}
        </div>

        <ActivityTimeline activities={activities} />
      </div>
    </div>
  )
}
