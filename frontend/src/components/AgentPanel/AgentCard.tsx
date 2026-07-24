import type { LiveAgent } from '../../types/agent'
import { AgentStatus } from './AgentStatus'
import type { RoutingPhase } from '../../types/agent'

interface AgentCardProps {
  agent: LiveAgent
  active: boolean
  phase?: RoutingPhase
}

export function AgentCard({ agent, active, phase = 'idle' }: AgentCardProps) {
  // Derive waiting state — we have a routing phase but haven't gotten a response yet
  const isWaiting = active && (phase === 'analyzing' || phase === 'thinking')
  const isResponding = active && phase === 'responding'
  const isCompleted = agent.status === 'completed'

  // Border / background treatment
  let borderLeft = '2px solid rgba(40,60,90,0.5)'
  let borderColor = 'var(--border-subtle)'
  let bgColor = 'var(--bg-container)'
  let shadowColor = 'none'

  if (isWaiting) {
    borderLeft = '2px solid var(--amber-bright)'
    borderColor = 'var(--accent-border)'
    bgColor = 'var(--accent-bg)'
    shadowColor = '0 4px 20px var(--accent-glow)'
  } else if (isResponding) {
    borderLeft = '2px solid var(--green-bright)'
    borderColor = 'var(--accent-border)'
    bgColor = 'var(--accent-bg)'
    shadowColor = '0 4px 20px var(--accent-glow)'
  } else if (isCompleted) {
    borderLeft = '2px solid var(--green-bright)'
    borderColor = 'var(--accent-border)'
    bgColor = 'var(--accent-bg)'
    shadowColor = 'none'
  }

  return (
    <article
      className="relative overflow-hidden rounded-xl p-4"
      style={{
        background: bgColor,
        border: `1px solid ${borderColor}`,
        borderLeft,
        boxShadow: shadowColor,
        opacity: !active && agent.status === 'idle' ? 0.65 : 1,
        transition: 'all 0.3s ease',
        transform: active ? 'translateY(-1px)' : undefined,
      }}
    >
      {/* Top-left glow when active */}
      {active && (
        <div
          aria-hidden="true"
          style={{
            pointerEvents: 'none',
            position: 'absolute',
            inset: 0,
            borderRadius: '0.75rem',
            background: isWaiting
              ? 'radial-gradient(ellipse at top left, var(--accent-bg) 0%, transparent 60%)'
              : 'radial-gradient(ellipse at top left, var(--accent-bg) 0%, transparent 60%)',
          }}
        />
      )}

      <div className="relative flex items-start gap-3">
        {/* Agent avatar */}
        <div
          className="flex size-11 shrink-0 items-center justify-center rounded-full text-sm font-bold"
          style={{
            background: active
              ? isWaiting
                ? 'var(--accent-bg)'
                : 'var(--accent-bg)'
              : 'var(--bg-container-high)',
            border: `1px solid ${active
              ? 'var(--accent-border)'
              : 'var(--border-subtle)'}`,
            color: active
              ? isWaiting ? 'var(--amber-bright)' : 'var(--accent-bright)'
              : 'var(--text-secondary)',
          }}
        >
          {agent.initial}
        </div>

        <div className="min-w-0 flex-1">
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
            <div className="min-w-0">
              <h3
                className="truncate font-heading text-sm font-bold"
                style={{ color: 'var(--text-primary)' }}
              >
                {agent.name}
              </h3>
              <p
                className="mt-0.5 truncate text-xs"
                style={{ color: 'var(--text-secondary)', opacity: 0.7 }}
              >
                {agent.role}
              </p>
            </div>
            <AgentStatus
              active={active}
              status={agent.status}
              waiting={isWaiting}
            />
          </div>

          {/* Skill tags */}
          <div className="mt-3 flex flex-wrap gap-1.5">
            {agent.handles.map((item) => (
              <span
                className="rounded-md px-1.5 py-1 text-[10px] leading-none"
                key={item}
                style={{
                  background: active
                    ? isWaiting
                      ? 'var(--accent-bg)'
                      : 'var(--accent-bg)'
                    : 'var(--bg-container-high)',
                  border: `1px solid ${active
                    ? 'var(--accent-border)'
                    : 'var(--border-subtle)'}`,
                  color: active
                    ? isWaiting ? 'var(--amber-bright)' : 'var(--accent-bright)'
                    : 'var(--text-muted)',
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
