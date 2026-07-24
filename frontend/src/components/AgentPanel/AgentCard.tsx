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
    borderColor = 'rgba(245,158,11,0.25)'
    bgColor = 'rgba(245,158,11,0.04)'
    shadowColor = '0 4px 20px rgba(245,158,11,0.06)'
  } else if (isResponding) {
    borderLeft = '2px solid var(--green-bright)'
    borderColor = 'rgba(52,211,153,0.25)'
    bgColor = 'rgba(52,211,153,0.04)'
    shadowColor = '0 4px 20px rgba(52,211,153,0.06)'
  } else if (isCompleted) {
    borderLeft = '2px solid var(--green-bright)'
    borderColor = 'rgba(52,211,153,0.2)'
    bgColor = 'rgba(52,211,153,0.03)'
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
              ? 'radial-gradient(ellipse at top left, rgba(245,158,11,0.06) 0%, transparent 60%)'
              : 'radial-gradient(ellipse at top left, rgba(52,211,153,0.06) 0%, transparent 60%)',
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
                ? 'rgba(245,158,11,0.1)'
                : 'rgba(52,211,153,0.1)'
              : 'var(--bg-container-high)',
            border: `1px solid ${active
              ? isWaiting ? 'rgba(245,158,11,0.3)' : 'rgba(52,211,153,0.3)'
              : 'var(--border-subtle)'}`,
            color: active
              ? isWaiting ? 'var(--amber-bright)' : 'var(--green-bright)'
              : 'var(--text-secondary)',
          }}
        >
          {agent.initial}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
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
                      ? 'rgba(245,158,11,0.07)'
                      : 'rgba(52,211,153,0.07)'
                    : 'var(--bg-container-high)',
                  border: `1px solid ${active
                    ? isWaiting ? 'rgba(245,158,11,0.15)' : 'rgba(52,211,153,0.15)'
                    : 'var(--border-subtle)'}`,
                  color: active
                    ? isWaiting ? 'rgba(245,158,11,0.8)' : 'rgba(52,211,153,0.8)'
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
