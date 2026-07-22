import axios from 'axios'
import api from './axios'
import type { APIError, ChatResponse, Conversation } from '../types/chat'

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
    const response = await api.post<ChatResponse>('/chat', {
      message,
      session_id: conversationId,
    })
    return response.data
  })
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
