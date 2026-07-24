import { useEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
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
  streamMessage,
  uploadRagFile,
} from '../services/chatApi'
import type {
  APIError,
  Agent,
  Message,
  Conversation,
  UploadedAttachment,
} from '../types/chat'

const defaultAgent: Agent = {
  id: 'web-mentor',
  name: 'Ethan',
  role: 'AI & Web Mentor',
}

const sidebarSessionKey = 'ai-assistant-sidebar-open'
const agentPanelSessionKey = 'ai-assistant-agent-panel-open'

function getInitialSidebarState() {
  if (typeof window === 'undefined') return true

  const storedState = sessionStorage.getItem(sidebarSessionKey)
  return storedState === null ? true : storedState === 'true'
}

function getIsDesktopViewport() {
  return typeof window !== 'undefined' && window.matchMedia('(min-width: 768px)').matches
}

function getInitialAgentPanelState() {
  if (typeof window === 'undefined') return true

  const storedState = sessionStorage.getItem(agentPanelSessionKey)
  return storedState === null ? true : storedState === 'true'
}

function getIsLargeViewport() {
  return typeof window !== 'undefined' && window.matchMedia('(min-width: 1024px)').matches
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

function attachmentReference(attachment: UploadedAttachment) {
  return `Uploaded file available in this conversation: ${attachment.fileName}`
}

export function ChatPage() {
  const [conversations, setConversations] = useState<Conversation[]>([])
  const [activeConversationId, setActiveConversationId] = useState<string | null>(
    null,
  )
  const [inputValue, setInputValue] = useState('')
  const [isSidebarOpen, setIsSidebarOpen] = useState(getInitialSidebarState)
  const [isDesktopViewport, setIsDesktopViewport] = useState(getIsDesktopViewport)
  const [isAgentPanelOpen, setIsAgentPanelOpen] = useState(
    getInitialAgentPanelState,
  )
  const [isLargeViewport, setIsLargeViewport] = useState(getIsLargeViewport)
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false)
  const [isMobileAgentPanelOpen, setIsMobileAgentPanelOpen] = useState(false)
  const [typingConversationIds, setTypingConversationIds] = useState<string[]>([])
  const [waitingForFirstChunkIds, setWaitingForFirstChunkIds] = useState<string[]>(
    [],
  )
  const inputRef = useRef<ChatInputHandle>(null)
  const sidebarToggleRef = useRef<HTMLButtonElement>(null)
  const agentPanelToggleRef = useRef<HTMLButtonElement>(null)
  const {
    agents,
    activeAgent,
    activities,
    phase: routingPhase,
    startRouting,
    markResponseComplete,
  } = useMockAgentRouting()

  useEffect(() => {
    sessionStorage.setItem(sidebarSessionKey, String(isSidebarOpen))
  }, [isSidebarOpen])

  useEffect(() => {
    sessionStorage.setItem(agentPanelSessionKey, String(isAgentPanelOpen))
  }, [isAgentPanelOpen])

  useEffect(() => {
    const mediaQuery = window.matchMedia('(min-width: 768px)')
    const handleChange = (event: MediaQueryListEvent) => {
      setIsDesktopViewport(event.matches)
      setIsMobileSidebarOpen(false)
    }

    mediaQuery.addEventListener('change', handleChange)
    return () => mediaQuery.removeEventListener('change', handleChange)
  }, [])

  useEffect(() => {
    const mediaQuery = window.matchMedia('(min-width: 1024px)')
    const handleChange = (event: MediaQueryListEvent) => {
      setIsLargeViewport(event.matches)
      setIsMobileAgentPanelOpen(false)
    }

    mediaQuery.addEventListener('change', handleChange)
    return () => mediaQuery.removeEventListener('change', handleChange)
  }, [])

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
    () =>
      conversations.map(({ id, title, group, messages }) => ({
        id,
        title,
        group,
        timestamp: messages.at(-1)?.timestamp,
      })),
    [conversations],
  )

  const isActiveConversationTyping = activeConversation
    ? typingConversationIds.includes(activeConversation.id)
    : false
  const isWaitingForFirstChunk = activeConversation
    ? waitingForFirstChunkIds.includes(activeConversation.id)
    : false
  const isStreaming = typingConversationIds.length > 0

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
    let respondingAgent: Agent | null = null
    const assistantMessageId = messageToReplaceId ?? createId('assistant')
    const streamedMessage: Message = {
      id: assistantMessageId,
      role: 'assistant',
      content: '',
      timestamp: new Date().toISOString(),
      agent: null,
      streaming: true,
    }

    startRouting(prompt)
    setTypingConversationIds((current) => [...current, conversationId])
    setWaitingForFirstChunkIds((current) => [...current, conversationId])
    updateConversation(conversationId, (conversation) => ({
      ...conversation,
      messages: messageToReplaceId
        ? conversation.messages.map((message) =>
            message.id === messageToReplaceId ? streamedMessage : message,
          )
        : [...conversation.messages, streamedMessage],
    }))

    try {
      respondingAgent = await streamMessage(prompt, conversationId, {
        onChunk: (chunk) => {
          flushSync(() => {
            setWaitingForFirstChunkIds((current) =>
              current.filter((id) => id !== conversationId),
            )
            updateConversation(conversationId, (conversation) => ({
              ...conversation,
              messages: conversation.messages.map((message) =>
                message.id === assistantMessageId
                  ? { ...message, content: `${message.content}${chunk}` }
                  : message,
              ),
            }))
          })
        },
      })

      updateConversation(conversationId, (conversation) => ({
        ...conversation,
        specialist: respondingAgent ?? conversation.specialist,
        messages: conversation.messages.map((message) =>
          message.id === assistantMessageId
            ? { ...message, agent: respondingAgent, streaming: false }
            : message,
        ),
      }))
    } catch (error: unknown) {
      const errorMessage = `${friendlyError(error)}\n\nUse the retry button below to try again.`
      updateConversation(conversationId, (conversation) => ({
        ...conversation,
        messages: conversation.messages.map((message) =>
          message.id === assistantMessageId
            ? {
                ...message,
                content: message.content
                  ? `${message.content}\n\n${errorMessage}`
                  : errorMessage,
                agent: conversation.specialist,
                streaming: false,
              }
            : message,
        ),
      }))
    } finally {
      markResponseComplete(respondingAgent)
      setTypingConversationIds((current) =>
        current.filter((id) => id !== conversationId),
      )
      setWaitingForFirstChunkIds((current) =>
        current.filter((id) => id !== conversationId),
      )
    }
  }

  const handleUploadFile = async (
    file: File,
    onProgress: (progress: number) => void,
  ): Promise<UploadedAttachment> => {
    if (!activeConversation) {
      throw {
        message: 'Start a chat before uploading a file.',
        retryable: false,
      } satisfies APIError
    }

    const response = await uploadRagFile(file, activeConversation.id, onProgress)

    return {
      id: createId('attachment'),
      fileName: response.file_name,
      originalName: file.name,
      mimeType: file.type,
      size: file.size,
      uploadedAt: new Date().toISOString(),
      response,
    }
  }

  const handleUploadComplete = (attachment: UploadedAttachment) => {
    if (!activeConversation) return

    const uploadMessage: Message = {
      id: createId('upload'),
      role: 'user',
      content: '',
      timestamp: new Date().toISOString(),
      attachments: [attachment],
    }

    updateConversation(activeConversation.id, (conversation) => ({
      ...conversation,
      title:
        conversation.messages.length === 0
          ? createConversationTitle(attachment.fileName)
          : conversation.title,
      messages: [...conversation.messages, uploadMessage],
    }))
  }

  const handleSendMessage = (
    message: string,
    attachments: UploadedAttachment[] = [],
  ) => {
    if (!activeConversation || isStreaming) return

    const attachmentText = attachments
      .map((attachment) => attachmentReference(attachment))
      .join('\n')
    const content = [message, attachmentText].filter(Boolean).join('\n\n')
    const userMessage: Message = {
      id: createId('user'),
      role: 'user',
      content,
      timestamp: new Date().toISOString(),
      attachments,
    }

    updateConversation(activeConversation.id, (conversation) => ({
      ...conversation,
      title:
        conversation.messages.length === 0
          ? createConversationTitle(message || attachments[0]?.fileName || '')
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
      updateConversation(chatId, (current) => ({
        ...renamed,
        messages:
          current.messages.length > renamed.messages.length
            ? current.messages
            : renamed.messages,
      }))
    } catch {
      // Preserve the server-backed title when rename fails.
    }
  }

  const handleChatSelect = async (chatId: string) => {
    setActiveConversationId(chatId)
    setInputValue('')
    try {
      const conversation = await getConversation(chatId)
      updateConversation(chatId, (current) =>
        current.messages.length > conversation.messages.length
          ? current
          : conversation,
      )
    } catch {
      // The already-loaded summary remains available.
    }
  }

  const handleRegenerate = (messageId: string) => {
    if (!activeConversation || isStreaming) return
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
          disabled={isStreaming}
          key={activeConversation.id}
          onChange={setInputValue}
          onSend={handleSendMessage}
          onUploadComplete={handleUploadComplete}
          onUploadFile={handleUploadFile}
          ref={inputRef}
          value={inputValue}
        />
      }
      header={
        <ChatHeader
          agentPanelControls={
            isLargeViewport
              ? 'live-ai-specialists'
              : 'mobile-live-ai-specialists'
          }
          agentPanelToggleRef={agentPanelToggleRef}
          isAgentPanelOpen={
            isLargeViewport ? isAgentPanelOpen : isMobileAgentPanelOpen
          }
          isSidebarOpen={
            isDesktopViewport ? isSidebarOpen : isMobileSidebarOpen
          }
          onToggleAgentPanel={() => {
            if (isLargeViewport) {
              setIsAgentPanelOpen((current) => !current)
            } else {
              setIsMobileSidebarOpen(false)
              setIsMobileAgentPanelOpen((current) => !current)
            }
          }}
          onToggleSidebar={() => {
            if (isDesktopViewport) {
              setIsSidebarOpen((current) => !current)
            } else {
              setIsMobileAgentPanelOpen(false)
              setIsMobileSidebarOpen((current) => !current)
            }
          }}
          sidebarToggleRef={sidebarToggleRef}
          specialist={displayedSpecialist}
          status={headerStatus}
        />
      }
      isMobileAgentPanelOpen={isMobileAgentPanelOpen}
      isAgentPanelOpen={isAgentPanelOpen}
      isMobileSidebarOpen={isMobileSidebarOpen}
      isSidebarOpen={isSidebarOpen}
      onMobileAgentPanelClose={() => setIsMobileAgentPanelOpen(false)}
      onAgentPanelClose={() => setIsAgentPanelOpen(false)}
      onMobileSidebarClose={() => setIsMobileSidebarOpen(false)}
      onSidebarClose={() => setIsSidebarOpen(false)}
      sidebarToggleRef={sidebarToggleRef}
      agentPanelToggleRef={agentPanelToggleRef}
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
        isTyping={isWaitingForFirstChunk}
        messages={activeConversation.messages}
        onRegenerate={handleRegenerate}
        onSuggestedQuestion={(question) => handleSendMessage(question)}
        specialistName={activeConversation.specialist.name}
      />
    </ChatLayout>
  )
}
