import type { LiveAgent, RoutingPhase } from '../../types/agent'
import { AgentStatus, type AgentVisualState } from './AgentStatus'

interface AgentCardProps {
  agent: LiveAgent
  active: boolean
  phase?: RoutingPhase
}

export function AgentCard({ agent, active, phase = 'idle' }: AgentCardProps) {
  // Existing agent status + routing phase drive one visual state. Active covers
  // thinking/responding, while the completed state always wins.
  const visualState: AgentVisualState =
    agent.status === 'completed'
      ? 'completed'
      : active || agent.status === 'thinking' || agent.status === 'responding'
        ? 'active'
        : 'idle'

  const statusLabel =
    visualState === 'completed'
      ? 'Completed'
      : phase === 'responding' || agent.status === 'responding'
        ? 'Responding...'
        : phase === 'thinking' || agent.status === 'thinking'
          ? 'Thinking...'
          : visualState === 'active'
            ? 'Waiting...'
            : 'Idle'

  return (
    <article
      className="agent-card relative overflow-hidden rounded-xl p-4"
      data-agent-state={visualState}
      style={{
        opacity: visualState === 'idle' ? 'var(--agent-idle-opacity)' : 1,
        transform: visualState === 'active' ? 'translateY(-1px)' : undefined,
      }}
    >
      {visualState !== 'idle' ? (
        <div
          aria-hidden="true"
          style={{
            pointerEvents: 'none',
            position: 'absolute',
            inset: 0,
            borderRadius: '0.75rem',
            background:
              'radial-gradient(ellipse at top left, var(--agent-state-glow) 0%, transparent 62%)',
          }}
        />
      ) : null}

      <div className="relative flex items-start gap-3">
        <div
          className="flex size-11 shrink-0 items-center justify-center rounded-full text-sm font-bold"
          style={{
            background: 'var(--agent-state-glow)',
            border: '1px solid var(--agent-state-border)',
            color: 'var(--agent-state-icon)',
            transition: 'all 280ms ease',
          }}
        >
          {agent.initial}
        </div>

        <div className="min-w-0 flex-1">
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
            <div className="min-w-0">
              <h3
                className="truncate font-sans text-sm font-semibold"
                style={{ color: 'var(--agent-state-name)' }}
              >
                {agent.name}
              </h3>
              {/* Role stays on its own line beneath the agent name. */}
              <p
                className="mt-0.5 truncate text-xs"
                style={{
                  color: 'var(--agent-state-role)',
                  opacity: 'var(--agent-role-opacity)',
                }}
              >
                {agent.role}
              </p>
            </div>
            <AgentStatus label={statusLabel} state={visualState} />
          </div>

          <div className="mt-3 flex flex-wrap gap-1.5">
            {agent.handles.map((item) => (
              <span
                className="rounded-md px-1.5 py-1 text-[10px] leading-none"
                key={item}
                style={{
                  background: 'var(--agent-state-glow)',
                  border: '1px solid var(--agent-state-border)',
                  color: 'var(--agent-state-tag)',
                  transition: 'all 280ms ease',
                }}
              >
                {item}
              </span>
            ))}
          </div>
        </div>
      </div>
    </article>
  )
}
