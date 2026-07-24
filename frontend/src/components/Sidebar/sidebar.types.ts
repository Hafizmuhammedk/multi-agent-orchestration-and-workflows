export interface ChatHistoryEntry {
  id: string
  title: string
  group: 'Today' | 'Previous 7 days'
  timestamp?: string
}
