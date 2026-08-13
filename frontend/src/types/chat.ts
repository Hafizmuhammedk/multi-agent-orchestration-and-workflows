export type MessageRole = 'user' | 'assistant'
export type SpecialistId = 'course-advisor' | 'financial-manager' | 'web-mentor'

export interface Agent {
  id: SpecialistId
  name: string
  role: string
}

export type Specialist = Agent

export interface Message {
  id: string
  role: MessageRole
  content: string
  timestamp: string
  agent?: Agent | null
  streaming?: boolean
  /** True once the client has finished this assistant message's one-time reveal. */
  hasRevealed?: boolean
  error?: boolean
  attachments?: UploadedAttachment[]
  responseTime?: number
}

export type ChatMessage = Message

export interface Conversation {
  id: string
  title: string
  group: 'Today' | 'Previous 7 days'
  specialist: Agent
  messages: Message[]
}

export interface ChatResponse {
  response: string
  session_id: string
  agent: Agent
  message: Message
}

export interface APIError {
  message: string
  status?: number
  retryable: boolean
  aborted?: boolean
}

export interface RagUploadResponse {
  status: string
  file_name: string
  session_id: string
  namespace: string
  pages: number
  chunks: number
}

export interface RagAskResponse {
  answer: string
  session_id: string
  agent: Agent
}


export interface UploadedAttachment {
  id: string
  fileName: string
  originalName: string
  mimeType: string
  size: number
  uploadedAt: string
  response: RagUploadResponse
}
