import { FileUp, X } from 'lucide-react'
import { memo } from 'react'
import type { AgentActivity, LiveAgent, RoutingPhase } from '../../types/agent'

interface AgentPanelProps {
  agents: LiveAgent[]
  activeAgentId: string | null
  activities: AgentActivity[]
  phase: RoutingPhase
  isEthanUploading?: boolean
  visibleAgentIds?: string[]
  onClose?: () => void
}

const responsibilities: Record<string, string> = {
  'course-advisor': 'Courses, admissions, and recommendations',
  'financial-manager': 'Fees, pricing, and payments',
  'web-mentor': 'Answers questions from uploaded PDFs',
}

export const AgentPanel = memo(function AgentPanel({ agents, activeAgentId, phase, isEthanUploading = false, visibleAgentIds, onClose }: AgentPanelProps) {
  const agent = agents.find(({ id }) => id === activeAgentId)
    ?? agents.find(({ id }) => !visibleAgentIds || visibleAgentIds.includes(id))
  const isResponding = phase === 'responding' || phase === 'thinking' || phase === 'analyzing'

  return (
    <div className="flex h-full flex-col p-4" style={{ background: 'var(--bg-surface)' }}>
      <div className="flex min-h-11 items-center justify-between">
        <h2 className="font-heading text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>Active specialist</h2>
        {onClose ? (
          <button aria-label="Close specialists panel" className="flex size-11 items-center justify-center rounded-lg xl:hidden" onClick={onClose} type="button">
            <X aria-hidden="true" className="size-4" />
          </button>
        ) : null}
      </div>
      {isEthanUploading ? (
        <div className="mt-3 flex items-center gap-2 rounded-lg p-3 text-sm" style={{ background: 'var(--accent-bg)', color: 'var(--accent-bright)' }}>
          <FileUp aria-hidden="true" className="size-4" />
          Indexing document…
        </div>
      ) : null}
      {agent ? (
        <article key={agent.id} className="agent-panel-card mt-3 rounded-lg p-4" style={{ background: 'var(--bg-container)' }}>
          <div className="flex items-center gap-3">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-lg font-semibold" style={{ background: 'var(--accent-bg)', color: 'var(--accent-bright)' }}>{agent.initial}</div>
            <div className="min-w-0 flex-1">
              <h3 className="truncate text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>{agent.name}</h3>
              <p className="truncate text-xs" style={{ color: 'var(--text-muted)' }}>{agent.role}</p>
            </div>
            <span className="flex items-center gap-1.5 text-xs" style={{ color: isResponding ? 'var(--accent-bright)' : 'var(--color-success)' }}>
              <span aria-hidden="true" className={isResponding ? 'agent-active-pulse size-2 rounded-full' : 'size-2 rounded-full'} style={{ background: 'currentColor' }} />
              {isResponding ? 'Responding' : 'Ready'}
            </span>
          </div>
          <p className="mt-3 text-sm leading-5" style={{ color: 'var(--text-secondary)' }}>{responsibilities[agent.id]}</p>
        </article>
      ) : null}
    </div>
  )
})
