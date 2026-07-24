import { useEffect, useMemo, useRef, useState } from 'react'
import { ChatHeader } from '../components/ChatHeader'
import { AgentPanel } from '../components/AgentPanel'
import { ChatInput, type ChatInputHandle } from '../components/ChatInput'
import { MessageList } from '../components/MessageList'
import { Sidebar, type ChatHistoryEntry } from '../components/Sidebar'
import { ChatLayout } from '../layouts/ChatLayout'
import { useMockAgentRouting } from '../hooks/useMockAgentRouting'
import {
  createConversation,
  deleteConversation,
  getConversation,
  getHistory,
  renameConversation,
  sendMessage,
} from '../services/chatApi'
import type { APIError, Agent, Message, Conversation } from '../types/chat'

const defaultAgent: Agent = {
  id: 'web-mentor',
  name: 'Noonu Bro',
  role: 'AI & Web Mentor',
}

function createId(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

function createLocalConversation(): Conversation {
  return {
    id: createId('unavailable'),
    title: 'New conversation',
    group: 'Today',
    specialist: defaultAgent,
    messages: [],
  }
}

function createConversationTitle(message: string) {
  const normalized = message.replace(/\s+/g, ' ').trim()
  return normalized.length > 42 ? `${normalized.slice(0, 42)}…` : normalized
}

function friendlyError(error: unknown): string {
  const apiError = error as APIError
  return apiError.message || 'The assistant is unavailable. Please try again.'
}

export function ChatPage() {
  const [conversations, setConversations] = useState<Conversation[]>([])
  const [activeConversationId, setActiveConversationId] = useState<string | null>(
    null,
  )
  const [inputValue, setInputValue] = useState('')
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false)
  const [isMobileAgentPanelOpen, setIsMobileAgentPanelOpen] = useState(false)
  const [typingConversationIds, setTypingConversationIds] = useState<string[]>([])
  const inputRef = useRef<ChatInputHandle>(null)
  const {
    agents,
    activeAgent,
    activities,
    phase: routingPhase,
    startRouting,
    markResponseComplete,
  } = useMockAgentRouting()

  useEffect(() => {
    let cancelled = false

    const loadHistory = async () => {
      try {
        const history = await getHistory()
        const nextConversations =
          history.length > 0 ? history : [await createConversation()]
        if (!cancelled) {
          setConversations(nextConversations)
          setActiveConversationId(nextConversations[0].id)
        }
      } catch {
        if (!cancelled) {
          const fallback = createLocalConversation()
          setConversations([fallback])
          setActiveConversationId(fallback.id)
        }
      }
    }

    void loadHistory()
    return () => {
      cancelled = true
    }
  }, [])

  const activeConversation =
    conversations.find((conversation) => conversation.id === activeConversationId) ??
    conversations[0]

  const historyEntries = useMemo<ChatHistoryEntry[]>(
    () => conversations.map(({ id, title, group }) => ({ id, title, group })),
    [conversations],
  )

  const isActiveConversationTyping = activeConversation
    ? typingConversationIds.includes(activeConversation.id)
    : false

  const updateConversation = (
    conversationId: string,
    update: (conversation: Conversation) => Conversation,
  ) => {
    setConversations((current) =>
      current.map((conversation) =>
        conversation.id === conversationId ? update(conversation) : conversation,
      ),
    )
  }

  const requestAssistant = async (
    conversationId: string,
    prompt: string,
    messageToReplaceId?: string,
  ) => {
    startRouting(prompt)
    setTypingConversationIds((current) => [...current, conversationId])
    try {
      const response = await sendMessage(prompt, conversationId)
      updateConversation(conversationId, (conversation) => ({
        ...conversation,
        specialist: response.agent,
        messages: messageToReplaceId
          ? conversation.messages.map((message) =>
              message.id === messageToReplaceId ? response.message : message,
            )
          : [...conversation.messages, response.message],
      }))
    } catch (error: unknown) {
      updateConversation(conversationId, (conversation) => ({
        ...conversation,
        messages: messageToReplaceId
          ? conversation.messages.map((message) =>
              message.id === messageToReplaceId
                ? {
                    id: messageToReplaceId,
                    role: 'assistant',
                    content: `${friendlyError(error)}\n\nUse the retry button below to try again.`,
                    timestamp: new Date().toISOString(),
                    agent: conversation.specialist,
                  }
                : message,
            )
          : [
              ...conversation.messages,
              {
                id: createId('error'),
                role: 'assistant',
                content: `${friendlyError(error)}\n\nUse the retry button below to try again.`,
                timestamp: new Date().toISOString(),
                agent: conversation.specialist,
              },
            ],
      }))
    } finally {
      markResponseComplete()
      setTypingConversationIds((current) =>
        current.filter((id) => id !== conversationId),
      )
    }
  }

  const handleSendMessage = (message: string, files: File[] = []) => {
    if (!activeConversation || isActiveConversationTyping) return

    const attachmentText = files
      .map((file) => `Attached file: **${file.name}**`)
      .join('\n')
    const content = [message, attachmentText].filter(Boolean).join('\n\n')
    const userMessage: Message = {
      id: createId('user'),
      role: 'user',
      content,
      timestamp: new Date().toISOString(),
    }

    updateConversation(activeConversation.id, (conversation) => ({
      ...conversation,
      title:
        conversation.messages.length === 0
          ? createConversationTitle(message || files[0]?.name || '')
          : conversation.title,
      messages: [...conversation.messages, userMessage],
    }))
    setInputValue('')
    void requestAssistant(activeConversation.id, content)
  }

  const handleNewChat = async () => {
    try {
      const conversation = await createConversation()
      setConversations((current) => [conversation, ...current])
      setActiveConversationId(conversation.id)
      setInputValue('')
      requestAnimationFrame(() => inputRef.current?.focus())
    } catch {
      // Keep the current, usable conversation when creation fails.
    }
  }

  const handleDeleteChat = async (chatId: string) => {
    try {
      await deleteConversation(chatId)
      let remaining = conversations.filter((conversation) => conversation.id !== chatId)
      if (remaining.length === 0) remaining = [await createConversation()]
      setConversations(remaining)
      if (chatId === activeConversationId) setActiveConversationId(remaining[0].id)
    } catch {
      // Preserve the chat when the server could not delete it.
    }
  }

  const handleRenameChat = async (chatId: string, title: string) => {
    try {
      const renamed = await renameConversation(chatId, title)
      updateConversation(chatId, () => renamed)
    } catch {
      // Preserve the server-backed title when rename fails.
    }
  }

  const handleChatSelect = async (chatId: string) => {
    setActiveConversationId(chatId)
    setInputValue('')
    try {
      const conversation = await getConversation(chatId)
      updateConversation(chatId, () => conversation)
    } catch {
      // The already-loaded summary remains available.
    }
  }

  const handleRegenerate = (messageId: string) => {
    if (!activeConversation || isActiveConversationTyping) return
    const messageIndex = activeConversation.messages.findIndex(
      (message) => message.id === messageId,
    )
    const previousUserMessage = activeConversation.messages
      .slice(0, messageIndex)
      .reverse()
      .find((message) => message.role === 'user')
    if (previousUserMessage) {
      void requestAssistant(
        activeConversation.id,
        previousUserMessage.content,
        messageId,
      )
    }
  }

  if (!activeConversation) return null

  const displayedSpecialist = activeAgent ?? activeConversation.specialist
  const headerStatus =
    routingPhase === 'idle'
      ? isActiveConversationTyping
        ? 'connecting'
        : 'online'
      : routingPhase

  return (
    <ChatLayout
      agentPanel={
        <AgentPanel
          activeAgentId={activeAgent?.id ?? null}
          activities={activities}
          agents={agents}
          onClose={() => setIsMobileAgentPanelOpen(false)}
          phase={routingPhase}
        />
      }
      composer={
        <ChatInput
          disabled={isActiveConversationTyping}
          onChange={setInputValue}
          onSend={handleSendMessage}
          ref={inputRef}
          resetKey={activeConversation.id}
          value={inputValue}
        />
      }
      header={
        <ChatHeader
          onOpenAgentPanel={() => {
            setIsMobileSidebarOpen(false)
            setIsMobileAgentPanelOpen(true)
          }}
          onOpenSidebar={() => {
            setIsMobileAgentPanelOpen(false)
            setIsMobileSidebarOpen(true)
          }}
          specialist={displayedSpecialist}
          status={headerStatus}
        />
      }
      isMobileAgentPanelOpen={isMobileAgentPanelOpen}
      isMobileSidebarOpen={isMobileSidebarOpen}
      onMobileAgentPanelClose={() => setIsMobileAgentPanelOpen(false)}
      onMobileSidebarClose={() => setIsMobileSidebarOpen(false)}
      sidebar={
        <Sidebar
          activeChatId={activeConversation.id}
          chats={historyEntries}
          onChatDelete={(id) => void handleDeleteChat(id)}
          onChatRename={(id, title) => void handleRenameChat(id, title)}
          onChatSelect={(id) => void handleChatSelect(id)}
          onClose={() => setIsMobileSidebarOpen(false)}
          onNewChat={() => void handleNewChat()}
        />
      }
    >
      <MessageList
        conversationId={activeConversation.id}
        isTyping={isActiveConversationTyping}
        messages={activeConversation.messages}
        onRegenerate={handleRegenerate}
        onSuggestedQuestion={(question) => handleSendMessage(question)}
        specialistName={activeConversation.specialist.name}
      />
    </ChatLayout>
  )
}
