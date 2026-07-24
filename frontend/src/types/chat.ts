export type MessageRole = 'user' | 'assistant'
export type SpecialistId = 'course-advisor' | 'financial-manager' | 'web-mentor'

export interface Agent {
  id: SpecialistId
  name: string
  role: string
}

export type Specialist = Agent

export interface Attachment {
  id: string
  name: string
  contentType: string
  size: number
  url: string
}

export interface Message {
  id: string
  role: MessageRole
  content: string
  timestamp: string
  agent?: Agent | null
  attachments?: Attachment[]
  streaming?: boolean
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
}
