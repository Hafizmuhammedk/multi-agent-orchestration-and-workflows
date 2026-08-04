import type { Agent, SpecialistId } from './chat'

export type AgentStatus = 'idle' | 'thinking' | 'responding' | 'completed'

export interface LiveAgent extends Agent {
  id: SpecialistId
  initial: string
  handles: string[]
  status: AgentStatus
}

export const specialistDefinitions: Omit<LiveAgent, 'status'>[] = [
  {
    id: 'course-advisor',
    name: 'Alex',
    role: 'Course Advisor',
    initial: 'A',
    handles: ['Courses', 'Admissions', 'Learning Path', 'Certifications'],
  },
  {
    id: 'financial-manager',
    name: 'Simon',
    role: 'Financial Manager',
    initial: 'S',
    handles: ['Fees', 'EMI', 'Pricing', 'Scholarships'],
  },
  {
    id: 'web-mentor',
    name: 'Ethan',
    role: 'Document Assistant',
    initial: 'E',
    handles: [],
  },
]

export function resolveSpecialist(agent: Agent | string): Agent | undefined {
  if (typeof agent !== 'string') return agent

  const normalizedAgent = agent.trim().toLowerCase()
  return specialistDefinitions.find(
    (specialist) =>
      specialist.id === normalizedAgent ||
      specialist.name.toLowerCase() === normalizedAgent ||
      specialist.role.toLowerCase() === normalizedAgent,
  )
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
