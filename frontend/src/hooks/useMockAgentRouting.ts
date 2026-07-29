import { useCallback, useEffect, useRef, useState } from 'react'
import type { Agent, SpecialistId } from '../types/chat'
import type {
  AgentActivity,
  AgentStatus,
  LiveAgent,
  RoutingPhase,
} from '../types/agent'
import { resolveSpecialist, specialistDefinitions } from '../types/agent'

const initialAgents = specialistDefinitions.map((agent) => ({
  ...agent,
  status: 'idle' as const,
}))

const getActivityTime = () => new Date().toISOString()

export function useMockAgentRouting() {
  const [agents, setAgents] = useState<LiveAgent[]>(initialAgents)
  const [activeAgentId, setActiveAgentId] = useState<SpecialistId | null>(null)
  const [phase, setPhase] = useState<RoutingPhase>('idle')
  const [activities, setActivities] = useState<AgentActivity[]>([])
  const timersRef = useRef<number[]>([])
  const runIdRef = useRef(0)

  const clearTimers = useCallback(() => {
    timersRef.current.forEach((timer) => window.clearTimeout(timer))
    timersRef.current = []
  }, [])

  useEffect(() => clearTimers, [clearTimers])

  const updatePhase = useCallback((nextPhase: RoutingPhase) => {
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

  const startRouting = useCallback(
    (message: string) => {
      void message
      clearTimers()
      const runId = runIdRef.current + 1
      runIdRef.current = runId
      setActiveAgentId(null)
      setAgentStatus(null, 'idle')
      updatePhase('analyzing')

      timersRef.current.push(
        window.setTimeout(() => {
          if (runId !== runIdRef.current) return
          updatePhase('thinking')
        }, 800),
        window.setTimeout(() => {
          if (runId !== runIdRef.current) return
          updatePhase('responding')
        }, 2000),
      )
    },
    [clearTimers, setAgentStatus, updatePhase],
  )

  const markAgentActive = useCallback(
    (respondingAgent: Agent | string) => {
      const specialist = resolveSpecialist(respondingAgent)
      if (!specialist) return

      // The specialist identity already arrives through the current chat stream.
      // Propagating it here makes the existing state recolor the card in real time.
      setActiveAgentId(specialist.id)
      setAgentStatus(specialist.id, 'responding')
      updatePhase('responding')
    },
    [setAgentStatus, updatePhase],
  )

  const markResponseComplete = useCallback(
    (respondingAgent: Agent | string | null) => {
      clearTimers()
      const specialist = respondingAgent
        ? resolveSpecialist(respondingAgent)
        : undefined

      setActiveAgentId(specialist?.id ?? null)
      setAgents((current) =>
        current.map((agent) => ({
          ...agent,
          status: agent.id === specialist?.id ? 'completed' : 'idle',
        })),
      )
      updatePhase(specialist ? 'completed' : 'idle')
      if (specialist) addActivity(`${specialist.name} answered`)
    },
    [addActivity, clearTimers, updatePhase],
  )

  const resetRouting = useCallback(() => {
    clearTimers()
    runIdRef.current += 1
    setActiveAgentId(null)
    setAgentStatus(null, 'idle')
    updatePhase('idle')
  }, [clearTimers, setAgentStatus, updatePhase])

  const activeAgent =
    agents.find((agent) => agent.id === activeAgentId) ?? null

  return {
    agents,
    activeAgent,
    activities,
    phase,
    startRouting,
    markAgentActive,
    markResponseComplete,
    resetRouting,
  }
}
