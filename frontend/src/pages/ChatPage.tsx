import { useEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { ChatHeader } from '../components/ChatHeader'
import { AgentPanel } from '../components/AgentPanel'
import { ChatInput, type ChatInputHandle } from '../components/ChatInput'
import { MessageList } from '../components/MessageList'
import { Sidebar, type ChatHistoryEntry } from '../components/Sidebar'
import { ChatLayout } from '../layouts/ChatLayout'
import { useMockAgentRouting } from '../hooks/useMockAgentRouting'
import { useTokenTracker } from '../hooks/useTokenTracker'
import {
  askRagFile,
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
  RagUploadResponse,
} from '../types/chat'

const defaultAgent: Agent = {
  id: 'web-mentor',
  name: 'your agent',
  role: 'AI & Web Mentor',
}

const ethanRagAgent: Agent = {
  id: 'web-mentor',
  name: 'Ethan',
  role: 'PDF RAG Agent',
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

function isPdfRelatedQuestion(prompt: string, hasPdf: boolean): boolean {
  if (!hasPdf) return false

  const normalized = prompt.toLowerCase()
  const isFeeQuery = /\b(fee|fees|emi|cost|price|pricing|scholarship|payment)\b/i.test(normalized)
  const isAdmissionQuery = /\b(admission|admissions|apply|enroll|enrollment|registration)\b/i.test(normalized)

  if (isFeeQuery || isAdmissionQuery) return false

  return true
}

export function ChatPage() {
  const [conversations, setConversations] = useState<Conversation[]>([])
  const [activeConversationId, setActiveConversationId] = useState<string | null>(
    null,
  )
  const [isWelcomeView, setIsWelcomeView] = useState(true)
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

  // Token Tracking & Depletion State
  const {
    tokensRemaining,
    tokensUsed,
    maxTokens,
    consumeTokens,
    isLimitReached,
  } = useTokenTracker(10000)
  const [isDepletingTokens, setIsDepletingTokens] = useState(false)

  // PDF Upload & RAG State
  const [uploadedPdfs, setUploadedPdfs] = useState<Record<string, RagUploadResponse>>({})
  const [isUploadingPdf, setIsUploadingPdf] = useState(false)
  const [pdfUploadProgress, setPdfUploadProgress] = useState(0)
  const [pdfUploadError, setPdfUploadError] = useState<string | null>(null)

  const inputRef = useRef<ChatInputHandle>(null)
  const sidebarToggleRef = useRef<HTMLButtonElement>(null)
  const agentPanelToggleRef = useRef<HTMLButtonElement>(null)
  const {
    agents,
    activeAgent,
    activities,
    phase: routingPhase,
    startRouting,
    markAgentActive,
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

  const handleUploadPdf = async (file: File) => {
    setIsUploadingPdf(true)
    setPdfUploadProgress(0)
    setPdfUploadError(null)

    // Deduct tokens for file ingestion
    consumeTokens(50)

    startRouting(`Indexing ${file.name}`)
    markAgentActive(ethanRagAgent)

    const targetSessionId = activeConversation?.id || createId('conv')

    try {
      const response = await uploadRagFile(
        file,
        targetSessionId,
        (progress) => setPdfUploadProgress(progress),
      )

      // Automatically create a new chat session for Ethan RAG
      const newId = createId('rag')
      const newConversation: Conversation = {
        id: newId,
        title: file.name.endsWith('.pdf') ? file.name : `${file.name}.pdf`,
        group: 'Today',
        specialist: ethanRagAgent,
        messages: [],
      }

      setConversations((current) => [newConversation, ...current])
      setActiveConversationId(newId)
      setUploadedPdfs((current) => ({
        ...current,
        [newId]: response,
      }))
      setIsWelcomeView(false)
      markResponseComplete(ethanRagAgent)
    } catch (error: unknown) {
      setPdfUploadError(friendlyError(error))
      markResponseComplete(null)
    } finally {
      setIsUploadingPdf(false)
    }
  }

  const handleRemovePdf = () => {
    if (!activeConversation) return
    setUploadedPdfs((current) => {
      const next = { ...current }
      delete next[activeConversation.id]
      return next
    })
    setPdfUploadError(null)
  }

  const requestEthanRag = async (
    conversationId: string,
    prompt: string,
    messageToReplaceId?: string,
  ) => {
    const assistantMessageId = messageToReplaceId ?? createId('assistant')
    const streamedMessage: Message = {
      id: assistantMessageId,
      role: 'assistant',
      content: '',
      timestamp: new Date().toISOString(),
      agent: ethanRagAgent,
      streaming: true,
    }

    startRouting(prompt)
    markAgentActive(ethanRagAgent)
    setTypingConversationIds((current) => [...current, conversationId])
    setWaitingForFirstChunkIds((current) => [...current, conversationId])
    setIsDepletingTokens(true)

    // Consume initial prompt tokens
    consumeTokens(Math.max(2, Math.ceil(prompt.length / 4)))

    updateConversation(conversationId, (conversation) => ({
      ...conversation,
      messages: messageToReplaceId
        ? conversation.messages.map((message) =>
            message.id === messageToReplaceId ? streamedMessage : message,
          )
        : [...conversation.messages, streamedMessage],
    }))

    try {
      const ragResponse = await askRagFile(prompt, conversationId)

      // Deplete tokens live based on response length
      const answerTokens = Math.max(10, Math.ceil(ragResponse.answer.length / 4))
      consumeTokens(answerTokens)

      updateConversation(conversationId, (conversation) => ({
        ...conversation,
        specialist: ragResponse.agent || ethanRagAgent,
        messages: conversation.messages.map((message) =>
          message.id === assistantMessageId
            ? {
                ...message,
                content: ragResponse.answer,
                agent: ragResponse.agent || ethanRagAgent,
                streaming: false,
              }
            : message,
        ),
      }))
      markResponseComplete(ragResponse.agent || ethanRagAgent)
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
                agent: ethanRagAgent,
                streaming: false,
              }
            : message,
        ),
      }))
      markResponseComplete(null)
    } finally {
      setIsDepletingTokens(false)
      setTypingConversationIds((current) =>
        current.filter((id) => id !== conversationId),
      )
      setWaitingForFirstChunkIds((current) =>
        current.filter((id) => id !== conversationId),
      )
    }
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
    setIsDepletingTokens(true)

    // Consume prompt tokens
    consumeTokens(Math.max(2, Math.ceil(prompt.length / 4)))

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
        onAgent: markAgentActive,
        onChunk: (chunk) => {
          // Real-time token depletion on each streaming chunk
          const chunkTokens = Math.max(1, Math.ceil(chunk.length / 4))
          consumeTokens(chunkTokens)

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
      setIsDepletingTokens(false)
      markResponseComplete(respondingAgent)
      setTypingConversationIds((current) =>
        current.filter((id) => id !== conversationId),
      )
      setWaitingForFirstChunkIds((current) =>
        current.filter((id) => id !== conversationId),
      )
    }
  }

  const handleSendMessage = (message: string) => {
    if (!activeConversation || isStreaming || isLimitReached) return

    setIsWelcomeView(false)

    const userMessage: Message = {
      id: createId('user'),
      role: 'user',
      content: message,
      timestamp: new Date().toISOString(),
    }

    updateConversation(activeConversation.id, (conversation) => ({
      ...conversation,
      title:
        conversation.messages.length === 0
          ? createConversationTitle(message)
          : conversation.title,
      messages: [...conversation.messages, userMessage],
    }))
    setInputValue('')

    const activePdf = uploadedPdfs[activeConversation.id]
    const shouldRouteToEthan = isPdfRelatedQuestion(message, Boolean(activePdf))

    if (shouldRouteToEthan) {
      void requestEthanRag(activeConversation.id, message)
    } else {
      void requestAssistant(activeConversation.id, message)
    }
  }

  const handleNewChat = () => {
    setIsWelcomeView(true)
    setInputValue('')
    requestAnimationFrame(() => inputRef.current?.focus())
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
    setIsWelcomeView(false)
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
    if (!activeConversation || isStreaming || isLimitReached) return
    const messageIndex = activeConversation.messages.findIndex(
      (message) => message.id === messageId,
    )
    const previousUserMessage = activeConversation.messages
      .slice(0, messageIndex)
      .reverse()
      .find((message) => message.role === 'user')
    if (previousUserMessage) {
      const activePdf = uploadedPdfs[activeConversation.id]
      const shouldRouteToEthan = isPdfRelatedQuestion(
        previousUserMessage.content,
        Boolean(activePdf),
      )
      if (shouldRouteToEthan) {
        void requestEthanRag(
          activeConversation.id,
          previousUserMessage.content,
          messageId,
        )
      } else {
        void requestAssistant(
          activeConversation.id,
          previousUserMessage.content,
          messageId,
        )
      }
    }
  }

  if (!activeConversation) return null

  const visibleAgentIds = isWelcomeView
    ? ['course-advisor', 'financial-manager']
    : [activeAgent?.id ?? activeConversation.specialist?.id ?? 'course-advisor']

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
          isEthanUploading={isUploadingPdf}
          onClose={() => setIsMobileAgentPanelOpen(false)}
          phase={routingPhase}
          visibleAgentIds={visibleAgentIds}
        />
      }
      composer={
        <ChatInput
          disabled={isStreaming || isLimitReached}
          key={activeConversation.id}
          onChange={setInputValue}
          onSend={handleSendMessage}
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
          isDepletingTokens={isDepletingTokens}
          isUploadingPdf={isUploadingPdf}
          maxTokens={maxTokens}
          onChatDelete={(id) => void handleDeleteChat(id)}
          onChatRename={(id, title) => void handleRenameChat(id, title)}
          onChatSelect={(id) => void handleChatSelect(id)}
          onClearPdfError={() => setPdfUploadError(null)}
          onClose={() => setIsMobileSidebarOpen(false)}
          onNewChat={handleNewChat}
          onRemovePdf={handleRemovePdf}
          onUploadPdf={(file) => void handleUploadPdf(file)}
          pdfUploadError={pdfUploadError}
          pdfUploadProgress={pdfUploadProgress}
          tokensRemaining={tokensRemaining}
          tokensUsed={tokensUsed}
          uploadedPdf={uploadedPdfs[activeConversation.id] ?? null}
        />
      }
    >
      <MessageList
        conversationId={activeConversation.id}
        isTyping={isWaitingForFirstChunk}
        isWelcomeView={isWelcomeView}
        messages={activeConversation.messages}
        onRegenerate={handleRegenerate}
        onSuggestedQuestion={(question) => handleSendMessage(question)}
        specialist={activeConversation.specialist}
        specialistName={activeConversation.specialist.name}
        uploadedPdf={uploadedPdfs[activeConversation.id] ?? null}
      />
    </ChatLayout>
  )
}
