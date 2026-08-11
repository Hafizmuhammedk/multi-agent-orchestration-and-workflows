import axios from 'axios'
import api, { notifyAuthenticationRequired } from './axios'
import { resolveSpecialist } from '../types/agent'
import type {
  APIError,
  Agent,
  ChatResponse,
  Conversation,
  Message,
  RagUploadResponse,
} from '../types/chat'

interface RawChatResponse {
  response?: string
  reply?: string
  session_id?: string
  agent: Agent | string
  message?: Message
}

interface StreamEvent {
  chunk?: string
  agent?: Agent | string | null
  done?: boolean
  error?: string
}

interface StreamHandlers {
  onChunk: (chunk: string) => void
  onAgent?: (agent: Agent) => void
  onDone?: () => void
}

function normalizeChatResponse(
  data: RawChatResponse,
  conversationId: string,
): ChatResponse {
  const agent = resolveSpecialist(data.agent)

  if (!agent) {
    throw new Error(`Unknown specialist: ${String(data.agent)}`)
  }

  const response = data.response ?? data.reply ?? ''
  const sessionId = data.session_id ?? conversationId

  return {
    response,
    session_id: sessionId,
    agent,
    message: data.message ?? {
      id: `assistant-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      role: 'assistant',
      content: response,
      timestamp: new Date().toISOString(),
      agent,
    },
  }
}

function toAPIError(error: unknown): APIError {
  if (axios.isAxiosError<{ detail?: string }>(error)) {
    return {
      message:
        error.response?.data?.detail ??
        'We could not reach the assistant. Please try again.',
      status: error.response?.status,
      retryable: !error.response || error.response.status >= 500,
    }
  }

  return {
    message: 'Something unexpected happened. Please try again.',
    retryable: true,
  }
}

async function request<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation()
  } catch (error: unknown) {
    throw toAPIError(error)
  }
}

export function sendMessage(
  message: string,
  conversationId: string,
): Promise<ChatResponse> {
  return request(async () => {
    const response = await api.post<RawChatResponse>('/chat', {
      message,
      session_id: conversationId,
    })
    return normalizeChatResponse(response.data, conversationId)
  })
}

export function uploadRagFile(
  file: File,
  conversationId: string,
  onProgress?: (progress: number) => void,
): Promise<RagUploadResponse> {
  return request(async () => {
    const formData = new FormData()
    formData.append('file', file)
    formData.append('session_id', conversationId)

    const response = await api.post<RagUploadResponse>('/rag/upload', formData, {
      // Let the browser set Content-Type with the correct boundary for multipart
      headers: {
        'Content-Type': 'multipart/form-data',
      },
      onUploadProgress: (event) => {
        if (!event.total) return
        onProgress?.(Math.round((event.loaded / event.total) * 100))
      },
    })

    const data = response.data

    // Graceful fallback: use original file name if the server did not echo it back
    if (!data.file_name) {
      data.file_name = file.name
    }

    return data
  })
}

export async function streamMessage(
  message: string,
  conversationId: string,
  { onAgent, onChunk, onDone }: StreamHandlers,
  signal?: AbortSignal,
): Promise<Agent> {
  const controller = new AbortController()
  let timeoutMessage = ''
  let responseTimer: number | undefined
  const connectionTimer = window.setTimeout(() => {
    timeoutMessage = 'The connection timed out. Please try again.'
    controller.abort()
  }, 8_000)
  const abortFromCaller = () => controller.abort()
  signal?.addEventListener('abort', abortFromCaller, { once: true })

  const resetResponseTimer = () => {
    window.clearTimeout(responseTimer)
    responseTimer = window.setTimeout(() => {
      timeoutMessage = 'The response timed out. Please try again.'
      controller.abort()
    }, 20_000)
  }

  try {
    const baseURL = (api.defaults.baseURL ?? '').replace(/\/+$/, '')
    const response = await fetch(`${baseURL}/chat/stream`, {
      method: 'POST',
      headers: {
        Accept: 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        message,
        session_id: conversationId,
      }),
      credentials: 'include',
      signal: controller.signal,
    })
    window.clearTimeout(connectionTimer)

    if (!response.ok) {
      if (response.status === 401) notifyAuthenticationRequired()
      const errorBody = (await response.json().catch(() => null)) as
        | { detail?: string }
        | null
      throw {
        message:
          errorBody?.detail ??
          'The assistant could not start streaming. Please try again.',
        status: response.status,
        retryable: response.status >= 500,
      } satisfies APIError
    }

    if (!response.body) {
      throw {
        message: 'Streaming is not available in this browser. Please try again.',
        retryable: true,
      } satisfies APIError
    }

    const reader = response.body.getReader()
    const decoder = new TextDecoder()
    let buffer = ''
    let respondingAgent: Agent | undefined
    let streamDone = false

    const processEvent = (rawEvent: string) => {
      const data = rawEvent
        .split('\n')
        .filter((line) => line.startsWith('data:'))
        .map((line) => line.slice(5).trimStart())
        .join('\n')

      if (!data) return

      const event = JSON.parse(data) as StreamEvent
      if (event.error) {
        throw {
          message: event.error,
          retryable: true,
        } satisfies APIError
      }

      if (event.chunk) onChunk(event.chunk)
      if (event.agent) {
        const specialist = resolveSpecialist(event.agent)
        if (specialist) {
          respondingAgent = specialist
          // Reuse the existing stream event to update the sidebar immediately;
          // no polling or additional event listener is introduced.
          onAgent?.(specialist)
        }
      }
      if (event.done) {
        streamDone = true
        onDone?.()
      }
    }

    resetResponseTimer()
    while (true) {
      const { value, done } = await reader.read()
      resetResponseTimer()
      buffer += decoder.decode(value, { stream: !done }).replace(/\r\n/g, '\n')

      let eventBoundary = buffer.indexOf('\n\n')
      while (eventBoundary >= 0) {
        processEvent(buffer.slice(0, eventBoundary))
        buffer = buffer.slice(eventBoundary + 2)
        eventBoundary = buffer.indexOf('\n\n')
      }

      if (done || streamDone) break
    }

    if (buffer.trim()) processEvent(buffer)

    if (!respondingAgent) {
      throw {
        message: 'The response ended before the specialist was identified. Please retry.',
        retryable: true,
      } satisfies APIError
    }

    return respondingAgent
  } catch (error: unknown) {
    if (signal?.aborted) {
      throw {
        message: 'Response stopped.',
        retryable: true,
        aborted: true,
      } satisfies APIError
    }
    if (timeoutMessage) {
      throw { message: timeoutMessage, retryable: true } satisfies APIError
    }
    if (
      typeof error === 'object' &&
      error !== null &&
      'message' in error &&
      'retryable' in error
    ) {
      throw error
    }

    throw {
      message: 'The response stream disconnected. Please try again.',
      retryable: true,
    } satisfies APIError
  } finally {
    window.clearTimeout(connectionTimer)
    window.clearTimeout(responseTimer)
    signal?.removeEventListener('abort', abortFromCaller)
  }
}

export function createConversation(
  title = 'New conversation',
): Promise<Conversation> {
  return request(async () => {
    const response = await api.post<Conversation>('/conversations', { title })
    return response.data
  })
}

export function getConversation(id: string): Promise<Conversation> {
  return request(async () => {
    const response = await api.get<Conversation>(`/conversations/${id}`)
    return response.data
  })
}

export function getHistory(): Promise<Conversation[]> {
  return request(async () => {
    const response = await api.get<Conversation[]>('/conversations')
    return response.data
  })
}

export function deleteConversation(id: string): Promise<void> {
  return request(async () => {
    await api.delete(`/conversations/${id}`)
  })
}

export function renameConversation(
  id: string,
  title: string,
): Promise<Conversation> {
  return request(async () => {
    const response = await api.patch<Conversation>(`/conversations/${id}`, {
      title,
    })
    return response.data
  })
}
