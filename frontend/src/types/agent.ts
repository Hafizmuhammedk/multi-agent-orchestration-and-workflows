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
    role: 'AI & Web Mentor',
    initial: 'N',
    handles: ['Document analyzing', 'Debugging', 'React', 'MERN', 'Code Review'],
  },
]

export const defaultSpecialistIds: SpecialistId[] = [
  'course-advisor',
  'financial-manager',
]

const financialKeywords = /\b(fee|fees|cost|price|pricing|emi|installment|installments|payment|payments|scholarship|scholarships|discount|discounts|refund|refunds)\b/i

const courseKeywords = /\b(course|courses|admission|admissions|apply|application|enroll|enrollment|registration|syllabus|batch|batches|certification|certifications|learning path|career|student service)\b/i

/**
 * Default chats deliberately expose only Alex and Simon. The keyword match is
 * made before the request is sent so the UI and request context stay aligned.
 */
export function selectDefaultSpecialist(message: string): Agent {
  if (financialKeywords.test(message)) {
    return specialistDefinitions.find(
      (specialist) => specialist.id === 'financial-manager',
    )!
  }

  if (courseKeywords.test(message)) {
    return specialistDefinitions.find(
      (specialist) => specialist.id === 'course-advisor',
    )!
  }

  return specialistDefinitions.find(
    (specialist) => specialist.id === 'course-advisor',
  )!
}

export interface AgentRequestContext {
  selectedAgent: Agent
  capabilities: string[]
  allowedAgentIds: SpecialistId[]
  mode: 'default' | 'pdf'
}

export function createAgentRequestContext(
  selectedAgent: Agent,
  mode: AgentRequestContext['mode'],
): AgentRequestContext {
  const definition = specialistDefinitions.find(
    (specialist) => specialist.id === selectedAgent.id,
  )

  return {
    selectedAgent,
    capabilities: definition?.handles ?? [],
    allowedAgentIds:
      mode === 'pdf' ? ['web-mentor'] : [...defaultSpecialistIds],
    mode,
  }
}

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
