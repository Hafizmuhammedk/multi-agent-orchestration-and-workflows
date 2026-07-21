export type MessageRole = 'user' | 'assistant'
export type SpecialistId = 'course-advisor' | 'financial-manager' | 'web-mentor'

export interface Specialist {
  id: SpecialistId
  name: string
  role: string
}

export interface ChatMessage {
  id: string
  role: MessageRole
  content: string
  timestamp: string
}

export interface Conversation {
  id: string
  title: string
  group: 'Today' | 'Previous 7 days'
  specialist: Specialist
  messages: ChatMessage[]
}
