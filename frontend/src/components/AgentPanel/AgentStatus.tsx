import type { AgentStatus as AgentStatusValue } from '../../types/agent'

interface AgentStatusProps {
  status: AgentStatusValue
  /** True while this agent is actively being waited on */
  active: boolean
  /** True while we are waiting for the first chunk (before response starts) */
  waiting?: boolean
}

export function AgentStatus({ status, active, waiting = false }: AgentStatusProps) {
  // Determine visual state
  let dotClass = ''
  let dotColor = 'var(--text-muted)'
  let label = 'Idle'
  let labelColor = 'var(--text-muted)'

  if (waiting && active) {
    // Yellow blinking — waiting for response to begin
    dotClass = 'blink-gold'
    dotColor = 'var(--amber-bright)'
    label = 'Waiting...'
    labelColor = 'var(--amber-bright)'
  } else if (active && status === 'responding') {
    // Green blinking — actively streaming response
    dotClass = 'blink-green'
    dotColor = 'var(--green-bright)'
    label = 'Responding...'
    labelColor = 'var(--green-bright)'
  } else if (status === 'completed') {
    // Green solid — done
    dotClass = ''
    dotColor = 'var(--green-bright)'
    label = 'Completed'
    labelColor = 'var(--green-bright)'
  } else if (status === 'thinking') {
    dotClass = 'blink-gold'
    dotColor = 'var(--amber-bright)'
    label = 'Thinking...'
    labelColor = 'var(--amber-bright)'
  } else {
    dotClass = ''
    dotColor = 'rgba(100,115,150,0.5)'
    label = 'Idle'
    labelColor = 'var(--text-muted)'
  }

  return (
    <div className="flex items-center gap-1.5 text-[11px] font-semibold">
      <span
        aria-hidden="true"
        className={dotClass}
        style={{
          display: 'inline-block',
          width: 7,
          height: 7,
          borderRadius: '50%',
          background: dotColor,
          flexShrink: 0,
        }}
      />
      <span style={{ color: labelColor }}>{label}</span>
    </div>
  )
}
