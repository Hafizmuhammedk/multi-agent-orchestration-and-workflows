export type AgentVisualState = 'idle' | 'active' | 'completed'

interface AgentStatusProps {
  state: AgentVisualState
  label: string
}

export function AgentStatus({ state, label }: AgentStatusProps) {
  const statusColor =
    state === 'active' && label === 'Responding...'
      ? 'var(--agent-active-responding-status)'
      : 'var(--agent-state-status)'

  return (
    <div className="flex items-center gap-1.5 text-[11px] font-semibold">
      <span
        aria-hidden="true"
        className={state === 'active' ? 'agent-active-pulse' : ''}
        style={{
          display: 'inline-block',
          width: 7,
          height: 7,
          borderRadius: '50%',
          background: statusColor,
          flexShrink: 0,
          transition: 'background-color 280ms ease',
        }}
      />
      <span style={{ color: statusColor }}>{label}</span>
    </div>
  )
}
