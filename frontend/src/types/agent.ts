import type { Agent, SpecialistId } from './chat'

export type AgentStatus = 'idle' | 'thinking' | 'responding' | 'completed'

export interface LiveAgent extends Agent {
  id: SpecialistId
  initial: string
  handles: string[]
  status: AgentStatus
  accent: 'purple' | 'blue' | 'green'
}

export interface AgentActivity {
  id: string
  message: string
  timestamp: string
}

export type RoutingPhase =
  | 'idle'
  | 'analyzing'
  | 'thinking'
  | 'responding'
  | 'completed'
