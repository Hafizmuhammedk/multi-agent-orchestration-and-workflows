import { useEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { useAuth } from '../contexts/AuthContext'
import { useTokens } from '../contexts/TokenContext'
import { AgentPanel } from '../components/AgentPanel'
import { ChatHeader } from '../components/ChatHeader'
import { ChatInput, type ChatInputHandle } from '../components/ChatInput'
import { MessageList } from '../components/MessageList'
import { Sidebar, type ChatHistoryEntry } from '../components/Sidebar'
import { ChatLayout } from '../layouts/ChatLayout'
import {
  createConversation,
  deleteConversation,
  getConversation,
  getHistory,
  renameConversation,
  streamMessage,
  uploadRagFile,
} from '../services/chatApi'
import { getDefaultSpecialist, specialistDefinitions } from '../types/agent'
import type { APIError, Agent, Conversation, Message, RagUploadResponse } from '../types/chat'

const sidebarSessionKey = 'ai-assistant-sidebar-open'
const agentPanelSessionKey = 'ai-assistant-agent-panel-open'
const uploadedDocumentsKeyPrefix = 'ai-assistant-uploaded-documents'

function storedBoolean(key: string, fallback: boolean) {
  if (typeof window === 'undefined') return fallback
  const value = sessionStorage.getItem(key)
  return value === null ? fallback : value === 'true'
}

function viewportMatches(query: string) {
  return typeof window !== 'undefined' && window.matchMedia(query).matches
}

function createId(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

function createConversationTitle(message: string) {
  const normalized = message.replace(/\s+/g, ' ').trim()
  return normalized.length > 42 ? `${normalized.slice(0, 42)}…` : normalized
}

function uploadedDocumentsKey(userId: string): string {
  return `${uploadedDocumentsKeyPrefix}:${userId}`
}

function loadUploadedDocuments(userId: string): Record<string, RagUploadResponse> {
  if (typeof window === 'undefined') return {}
  try {
    // Remove the legacy cross-account metadata cache before loading this user.
    localStorage.removeItem(uploadedDocumentsKeyPrefix)
    return JSON.parse(localStorage.getItem(uploadedDocumentsKey(userId)) ?? '{}')
  } catch {
    return {}
  }
}

function normalizeConversation(conversation: Conversation): Conversation {
  return {
    ...conversation,
    group: conversation.group ?? 'Today',
    messages: conversation.messages ?? [],
    specialist: conversation.specialist ?? getDefaultSpecialist(),
  }
}

function createInitialLocalConversation(): Conversation {
  return normalizeConversation({
    id: `local-init-${Date.now()}`,
    title: 'New conversation',
    messages: [],
    group: 'Today',
    specialist: getDefaultSpecialist(),
  })
}

function errorMessage(error: unknown, context: 'chat' | 'pdf' = 'chat') {
  const apiError = error as APIError
  if (context === 'pdf') {
    if (apiError.status === 400) return 'This PDF could not be read.'
    if (apiError.status === 401) return 'Your session is not authorized. Please sign in again.'
    if (apiError.status === 404) return 'This conversation no longer exists. Start a new chat and try again.'
    if (apiError.status === 413) return 'PDF must be 10 MB or smaller.'
    if (apiError.status === 502) return 'Document indexing failed. Try again.'
  }
  if (apiError.status === 401) return 'Your session is not authorized. Please sign in again.'
  if (apiError.status === 404) return 'This conversation no longer exists. Start a new chat.'
  return apiError.message || 'The assistant is unavailable. Please try again.'
}

export function ChatPage() {
  const { user } = useAuth()
  const ownerStorageId = user?.id ?? 'unauthenticated'
  const [conversations, setConversations] = useState<Conversation[]>(() => [
    createInitialLocalConversation(),
  ])
  const [activeConversationId, setActiveConversationId] = useState<string | null>(
    () => conversations[0]?.id ?? null,
  )
  const [inputValue, setInputValue] = useState('')
  const [loadError, setLoadError] = useState<string | null>(null)
  const [isWelcomeView, setIsWelcomeView] = useState(true)
  const [isSidebarOpen, setIsSidebarOpen] = useState(() => storedBoolean(sidebarSessionKey, true))
  const [isAgentPanelOpen, setIsAgentPanelOpen] = useState(() => storedBoolean(agentPanelSessionKey, true))
  const [isDesktopViewport, setIsDesktopViewport] = useState(() => viewportMatches('(min-width: 768px)'))
  const [isLargeViewport, setIsLargeViewport] = useState(() => viewportMatches('(min-width: 1280px)'))
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false)
  const [isMobileAgentPanelOpen, setIsMobileAgentPanelOpen] = useState(false)
  const [streamingConversationId, setStreamingConversationId] = useState<string | null>(null)
  const [waitingForFirstChunk, setWaitingForFirstChunk] = useState(false)
  const [lastAgent, setLastAgent] = useState<Agent | null>(null)
  const [uploadedPdfs, setUploadedPdfs] = useState(() =>
    loadUploadedDocuments(ownerStorageId),
  )
  const [isUploadingPdf, setIsUploadingPdf] = useState(false)
  const [pdfUploadProgress, setPdfUploadProgress] = useState(0)
  const [pdfUploadError, setPdfUploadError] = useState<string | null>(null)
  const { consumeTokensForMessage, consumeTokensForResponse } = useTokens()

  const inputRef = useRef<ChatInputHandle>(null)
  const sidebarToggleRef = useRef<HTMLButtonElement>(null)
  const agentPanelToggleRef = useRef<HTMLButtonElement>(null)
  const streamControllerRef = useRef<AbortController | null>(null)
  const streamedContentRef = useRef<string>('')

  useEffect(() => {
    sessionStorage.setItem(sidebarSessionKey, String(isSidebarOpen))
  }, [isSidebarOpen])

  useEffect(() => {
    sessionStorage.setItem(agentPanelSessionKey, String(isAgentPanelOpen))
  }, [isAgentPanelOpen])

  useEffect(() => {
    localStorage.setItem(
      uploadedDocumentsKey(ownerStorageId),
      JSON.stringify(uploadedPdfs),
    )
  }, [ownerStorageId, uploadedPdfs])

  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 768px)')
    const large = window.matchMedia('(min-width: 1280px)')
    const updateDesktop = (event: MediaQueryListEvent) => {
      setIsDesktopViewport(event.matches)
      setIsMobileSidebarOpen(false)
    }
    const updateLarge = (event: MediaQueryListEvent) => {
      setIsLargeViewport(event.matches)
      setIsMobileAgentPanelOpen(false)
    }
    desktop.addEventListener('change', updateDesktop)
    large.addEventListener('change', updateLarge)
    return () => {
      desktop.removeEventListener('change', updateDesktop)
      large.removeEventListener('change', updateLarge)
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      try {
        const history = await getHistory()
        if (cancelled) return
        if (history.length > 0) {
          const next = history.map(normalizeConversation)
          setConversations(next)
          setActiveConversationId(next[0].id)
          setIsWelcomeView(next[0].messages.length === 0)
        } else {
          const created = normalizeConversation(await createConversation())
          if (!cancelled) {
            setConversations((current) => {
              const hasTempOnly =
                current.length === 1 && current[0].id.startsWith('local-init-')
              return hasTempOnly ? [created] : [created, ...current]
            })
            setActiveConversationId(created.id)
            setIsWelcomeView(true)
          }
        }
        setLoadError(null)
      } catch (error) {
        if (!cancelled) {
          // Keep local state responsive if history fetch fails or takes time
          console.warn('History fetch notice:', error)
        }
      }
    }
    void load()
    return () => {
      cancelled = true
      streamControllerRef.current?.abort()
    }
  }, [])

  const activeConversation =
    conversations.find(({ id }) => id === activeConversationId) ?? conversations[0]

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

  const historyEntries = useMemo<ChatHistoryEntry[]>(
    () => conversations.map(({ id, title, group, messages }) => ({
      id,
      title,
      group,
      timestamp: messages.at(-1)?.timestamp,
    })),
    [conversations],
  )

  const handleUploadPdf = async (file: File) => {
    if (isUploadingPdf || streamingConversationId) return
    setIsUploadingPdf(true)
    setPdfUploadProgress(0)
    setPdfUploadError(null)
    try {
      const created = normalizeConversation(await createConversation(file.name))
      const upload = await uploadRagFile(file, created.id, setPdfUploadProgress)
      const sessionId = upload.session_id || created.id
      let conversation = { ...created, id: sessionId, title: upload.file_name }
      if (sessionId !== created.id) {
        conversation = normalizeConversation(await getConversation(sessionId))
      }
      setConversations((current) => [
        conversation,
        ...current.filter(({ id }) => id !== created.id && id !== sessionId),
      ])
      setUploadedPdfs((current) => ({ ...current, [sessionId]: upload }))
      setActiveConversationId(sessionId)
      setIsWelcomeView(false)
      setInputValue('')
      requestAnimationFrame(() => inputRef.current?.focus())
    } catch (error) {
      setPdfUploadError(errorMessage(error, 'pdf'))
    } finally {
      setIsUploadingPdf(false)
    }
  }

  const syncConversation = async (conversationId: string) => {
    try {
      const serverConversation = normalizeConversation(await getConversation(conversationId))
      updateConversation(conversationId, (localConversation) =>
        serverConversation.messages.length >= localConversation.messages.length
          ? serverConversation
          : localConversation,
      )
    } catch {
      // The streamed local response remains visible if synchronization is delayed.
    }
  }

  const requestAssistant = async (
    conversationId: string,
    prompt: string,
    messageToReplaceId?: string,
  ) => {
    const assistantMessageId = messageToReplaceId ?? createId('assistant')
    const assistantMessage: Message = {
      id: assistantMessageId,
      role: 'assistant',
      content: '',
      timestamp: new Date().toISOString(),
      agent: null,
      streaming: true,
      error: false,
    }
    const controller = new AbortController()
    streamControllerRef.current = controller
    setStreamingConversationId(conversationId)
    setWaitingForFirstChunk(true)
    setLastAgent(null)
    streamedContentRef.current = ''
    updateConversation(conversationId, (conversation) => ({
      ...conversation,
      messages: messageToReplaceId
        ? conversation.messages.map((message) => message.id === messageToReplaceId ? assistantMessage : message)
        : [...conversation.messages, assistantMessage],
    }))

    try {
      const agent = await streamMessage(
        prompt,
        conversationId,
        {
          onChunk: (chunk) => {
            streamedContentRef.current += chunk
            flushSync(() => {
              setWaitingForFirstChunk(false)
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
          onAgent: setLastAgent,
        },
        controller.signal,
      )
      setLastAgent(agent)
      consumeTokensForResponse(streamedContentRef.current)
      updateConversation(conversationId, (conversation) => ({
        ...conversation,
        specialist: agent,
        messages: conversation.messages.map((message) =>
          message.id === assistantMessageId
            ? { ...message, agent, streaming: false, error: false }
            : message,
        ),
      }))
    } catch (error) {
      const apiError = error as APIError
      updateConversation(conversationId, (conversation) => ({
        ...conversation,
        messages: conversation.messages
          .map((message) => {
            if (message.id !== assistantMessageId) return message
            if (apiError.aborted) return { ...message, streaming: false }
            const detail = errorMessage(error)
            return {
              ...message,
              content: message.content ? `${message.content}\n\n${detail}` : detail,
              streaming: false,
              error: true,
            }
          })
          .filter((message) => !(apiError.aborted && message.id === assistantMessageId && !message.content)),
      }))
    } finally {
      // A stopped request can finish after a newer request has started. Only
      // the controller that still owns the stream may clear the UI state.
      if (streamControllerRef.current === controller) {
        streamControllerRef.current = null
        setStreamingConversationId((current) =>
          current === conversationId ? null : current,
        )
        setWaitingForFirstChunk(false)
      }
      await syncConversation(conversationId)
      if (streamControllerRef.current === null) {
        requestAnimationFrame(() => inputRef.current?.focus())
      }
    }
  }

  const handleSendMessage = async (message: string) => {
    if (!activeConversation || streamingConversationId) return
    let targetConversationId = activeConversation.id

    // Show the user message and switch to chat view immediately — no waiting for
    // the API call. This makes suggested question clicks feel instant.
    consumeTokensForMessage(message)
    setIsWelcomeView(false)
    const userMessage: Message = {
      id: createId('user'),
      role: 'user',
      content: message,
      timestamp: new Date().toISOString(),
    }
    setInputValue('')

    if (targetConversationId.startsWith('local-init-')) {
      // Optimistically add the user message to the local placeholder conversation
      // so the UI renders instantly, then swap it for the real conversation ID.
      updateConversation(targetConversationId, (conversation) => ({
        ...conversation,
        title: createConversationTitle(message),
        messages: [...conversation.messages, userMessage],
      }))

      try {
        const created = normalizeConversation(
          await createConversation(createConversationTitle(message)),
        )
        targetConversationId = created.id
        const currentActiveId = activeConversation.id
        // Replace local placeholder with real conversation, carrying over the
        // user message that was already displayed.
        setConversations((current) =>
          current.map((c) =>
            c.id === currentActiveId
              ? { ...created, messages: [...(created.messages ?? []), userMessage] }
              : c,
          ),
        )
        setActiveConversationId(created.id)
      } catch (error) {
        setLoadError(errorMessage(error))
        return
      }
    } else {
      updateConversation(targetConversationId, (conversation) => ({
        ...conversation,
        title: conversation.messages.length
          ? conversation.title
          : createConversationTitle(message),
        messages: [...conversation.messages, userMessage],
      }))
    }

    void requestAssistant(targetConversationId, message)
  }

  const handleRetry = (messageId: string) => {
    if (!activeConversation || streamingConversationId) return
    const index = activeConversation.messages.findIndex(({ id }) => id === messageId)
    const prompt = activeConversation.messages.slice(0, index).reverse().find(({ role }) => role === 'user')
    if (prompt) void requestAssistant(activeConversation.id, prompt.content, messageId)
  }

  const handleStop = () => streamControllerRef.current?.abort()

  const handleNewChat = async () => {
    handleStop()
    setInputValue('')
    setPdfUploadError(null)
    try {
      const conversation = normalizeConversation(await createConversation())
      setConversations((current) => [conversation, ...current])
      setActiveConversationId(conversation.id)
      setLastAgent(null)
      setIsWelcomeView(true)
      requestAnimationFrame(() => inputRef.current?.focus())
    } catch (error) {
      setLoadError(errorMessage(error))
    }
  }

  const handleDeleteChat = async (chatId: string) => {
    try {
      await deleteConversation(chatId)
      setUploadedPdfs((current) => {
        const next = { ...current }
        delete next[chatId]
        return next
      })
      let remaining = conversations.filter(({ id }) => id !== chatId)
      if (!remaining.length) remaining = [normalizeConversation(await createConversation())]
      setConversations(remaining)
      if (chatId === activeConversationId) setActiveConversationId(remaining[0].id)
    } catch {
      // Preserve the row when the server could not delete the conversation.
    }
  }

  const handleRenameChat = async (chatId: string, title: string) => {
    try {
      const renamed = normalizeConversation(await renameConversation(chatId, title))
      updateConversation(chatId, (current) => ({
        ...renamed,
        messages: current.messages.length > renamed.messages.length ? current.messages : renamed.messages,
      }))
    } catch {
      // Preserve the server-backed title when rename fails.
    }
  }

  const handleChatSelect = async (chatId: string) => {
    setActiveConversationId(chatId)
    setInputValue('')
    setLastAgent(null)
    setIsWelcomeView(false)
    await syncConversation(chatId)
  }

  if (!activeConversation) {
    return (
      <main className="flex h-dvh items-center justify-center p-6" style={{ background: 'var(--bg-base)' }}>
        <div className="max-w-md text-center">
          <h1 className="font-heading text-xl font-semibold" style={{ color: 'var(--text-primary)' }}>Chat is unavailable</h1>
          <p className="mt-2 text-sm" style={{ color: 'var(--text-secondary)' }}>{loadError ?? 'Loading conversations…'}</p>
          {loadError ? <button className="mt-4 min-h-11 rounded-lg px-4 text-sm font-semibold" onClick={() => window.location.reload()} style={{ background: 'var(--accent-main)', color: 'var(--bg-base)' }} type="button">Retry</button> : null}
        </div>
      </main>
    )
  }

  const isActiveStreaming = streamingConversationId === activeConversation.id
  const displayedSpecialist = lastAgent ?? activeConversation.specialist ?? getDefaultSpecialist()
  const liveAgents = specialistDefinitions
    .filter(({ id }) => id === displayedSpecialist.id)
    .map((agent) => ({
      ...agent,
      status: isActiveStreaming ? ('responding' as const) : ('completed' as const),
    }))

  return (
    <ChatLayout
      agentPanel={
        <AgentPanel
          activeAgentId={displayedSpecialist.id}
          activities={[]}
          agents={liveAgents}
          isEthanUploading={isUploadingPdf}
          onClose={() => setIsMobileAgentPanelOpen(false)}
          phase={isActiveStreaming ? 'responding' : 'completed'}
          visibleAgentIds={[displayedSpecialist.id]}
        />
      }
      composer={
        <ChatInput
          disabled={Boolean(streamingConversationId) || isUploadingPdf}
          error={pdfUploadError}
          isStreaming={isActiveStreaming}
          isUploadingPdf={isUploadingPdf}
          key={activeConversation.id}
          onChange={setInputValue}
          onClearError={() => setPdfUploadError(null)}
          onSend={handleSendMessage}
          onStop={handleStop}
          onUploadPdf={(file) => void handleUploadPdf(file)}
          pdfUploadProgress={pdfUploadProgress}
          ref={inputRef}
          uploadedPdf={uploadedPdfs[activeConversation.id] ?? null}
          value={inputValue}
        />
      }
      header={
        <ChatHeader
          agentPanelControls={isLargeViewport ? 'live-ai-specialists' : 'mobile-live-ai-specialists'}
          agentPanelToggleRef={agentPanelToggleRef}
          isAgentPanelOpen={isLargeViewport ? isAgentPanelOpen : isMobileAgentPanelOpen}
          isSidebarOpen={isDesktopViewport ? isSidebarOpen : isMobileSidebarOpen}
          onToggleAgentPanel={() => {
            if (isLargeViewport) setIsAgentPanelOpen((current) => !current)
            else {
              setIsMobileSidebarOpen(false)
              setIsMobileAgentPanelOpen((current) => !current)
            }
          }}
          onToggleSidebar={() => {
            if (isDesktopViewport) setIsSidebarOpen((current) => !current)
            else {
              setIsMobileAgentPanelOpen(false)
              setIsMobileSidebarOpen((current) => !current)
            }
          }}
          sidebarToggleRef={sidebarToggleRef}
          specialist={displayedSpecialist}
          status={isActiveStreaming ? (waitingForFirstChunk ? 'connecting' : 'responding') : 'online'}
        />
      }
      isAgentPanelOpen={isAgentPanelOpen}
      isMobileAgentPanelOpen={isMobileAgentPanelOpen}
      isMobileSidebarOpen={isMobileSidebarOpen}
      isSidebarOpen={isSidebarOpen}
      onAgentPanelClose={() => setIsAgentPanelOpen(false)}
      onMobileAgentPanelClose={() => setIsMobileAgentPanelOpen(false)}
      onMobileSidebarClose={() => setIsMobileSidebarOpen(false)}
      onSidebarClose={() => setIsSidebarOpen(false)}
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
      sidebarToggleRef={sidebarToggleRef}
      agentPanelToggleRef={agentPanelToggleRef}
    >
      <MessageList
        conversationId={activeConversation.id}
        isTyping={isActiveStreaming && waitingForFirstChunk}
        isWelcomeView={isWelcomeView}
        messages={activeConversation.messages}
        onRegenerate={handleRetry}
        onSuggestedQuestion={handleSendMessage}
        specialist={displayedSpecialist}
        specialistName={displayedSpecialist.name}
        uploadedPdf={uploadedPdfs[activeConversation.id] ?? null}
      />
    </ChatLayout>
  )
}
