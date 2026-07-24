import { useCallback, useEffect, useRef, useState } from 'react'
import type { SpecialistId } from '../types/chat'
import type {
  AgentActivity,
  AgentStatus,
  LiveAgent,
  RoutingPhase,
} from '../types/agent'

const agentDefinitions: Omit<LiveAgent, 'status'>[] = [
  {
    id: 'course-advisor',
    name: 'Alex',
    role: 'Course Advisor',
    initial: 'A',
    handles: ['Courses', 'Admissions', 'Learning Path', 'Certifications'],
    accent: 'purple',
  },
  {
    id: 'financial-manager',
    name: 'Simon',
    role: 'Financial Manager',
    initial: 'S',
    handles: ['Fees', 'EMI', 'Pricing', 'Scholarships'],
    accent: 'blue',
  },
  {
    id: 'web-mentor',
    name: 'Noonu Bro',
    role: 'AI & Web Mentor',
    initial: 'N',
    handles: ['Programming', 'Debugging', 'React', 'MERN', 'Code Review'],
    accent: 'green',
  },
]

const initialAgents = agentDefinitions.map((agent) => ({
  ...agent,
  status: 'idle' as const,
}))

const routeMessage = (message: string): SpecialistId => {
  const normalizedMessage = message.toLowerCase()

  if (['fees', 'price', 'payment', 'emi'].some((term) => normalizedMessage.includes(term))) {
    return 'financial-manager'
  }

  if (
    ['course', 'admission', 'certificate', 'enroll'].some((term) =>
      normalizedMessage.includes(term),
    )
  ) {
    return 'course-advisor'
  }

  return 'web-mentor'
}

const getActivityTime = () =>
  new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(new Date())

export function useMockAgentRouting() {
  const [agents, setAgents] = useState<LiveAgent[]>(initialAgents)
  const [activeAgentId, setActiveAgentId] = useState<SpecialistId | null>(null)
  const [phase, setPhase] = useState<RoutingPhase>('idle')
  const [activities, setActivities] = useState<AgentActivity[]>([])
  const timersRef = useRef<number[]>([])
  const responseReadyRef = useRef(false)
  const phaseRef = useRef<RoutingPhase>('idle')
  const runIdRef = useRef(0)
  const selectedAgentIdRef = useRef<SpecialistId | null>(null)

  const clearTimers = useCallback(() => {
    timersRef.current.forEach((timer) => window.clearTimeout(timer))
    timersRef.current = []
  }, [])

  useEffect(() => clearTimers, [clearTimers])

  const updatePhase = useCallback((nextPhase: RoutingPhase) => {
    phaseRef.current = nextPhase
    setPhase(nextPhase)
  }, [])

  const addActivity = useCallback((message: string) => {
    const activity: AgentActivity = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      message,
      timestamp: getActivityTime(),
    }
    setActivities((current) => [...current, activity].slice(-5))
  }, [])

  const setAgentStatus = useCallback(
    (agentId: SpecialistId | null, status: AgentStatus) => {
      setAgents((current) =>
        current.map((agent) => ({
          ...agent,
          status: agent.id === agentId ? status : 'idle',
        })),
      )
    },
    [],
  )

  const completeRouting = useCallback(
    (runId: number) => {
      if (runId !== runIdRef.current) return
      updatePhase('completed')
      setAgents((current) =>
        current.map((agent) => ({
          ...agent,
          status:
            agent.id === selectedAgentIdRef.current ? 'completed' : 'idle',
        })),
      )
      addActivity('Completed')
    },
    [addActivity, updatePhase],
  )

  const startRouting = useCallback(
    (message: string) => {
      clearTimers()
      const runId = runIdRef.current + 1
      runIdRef.current = runId
      responseReadyRef.current = false
      setActiveAgentId(null)
      setAgentStatus(null, 'idle')
      updatePhase('analyzing')
      addActivity('Analyzing message...')

      const selectedAgentId = routeMessage(message)
      selectedAgentIdRef.current = selectedAgentId
      const selectedAgent = agentDefinitions.find(
        (agent) => agent.id === selectedAgentId,
      )

      timersRef.current.push(
        window.setTimeout(() => {
          if (runId !== runIdRef.current) return
          setActiveAgentId(selectedAgentId)
          setAgentStatus(selectedAgentId, 'thinking')
          updatePhase('thinking')
          addActivity(`Routing to ${selectedAgent?.name ?? 'specialist'}`)
        }, 800),
        window.setTimeout(() => {
          if (runId !== runIdRef.current) return
          setAgentStatus(selectedAgentId, 'responding')
          updatePhase('responding')
          addActivity('Generating response')

          if (responseReadyRef.current) {
            timersRef.current.push(
              window.setTimeout(() => completeRouting(runId), 350),
            )
          }
        }, 2000),
      )
    },
    [addActivity, clearTimers, completeRouting, setAgentStatus, updatePhase],
  )

  const markResponseComplete = useCallback(() => {
    responseReadyRef.current = true
    if (phaseRef.current === 'responding') {
      completeRouting(runIdRef.current)
    }
  }, [completeRouting])

  const activeAgent =
    agents.find((agent) => agent.id === activeAgentId) ?? null

  return {
    agents,
    activeAgent,
    activities,
    phase,
    startRouting,
    markResponseComplete,
  }
}
