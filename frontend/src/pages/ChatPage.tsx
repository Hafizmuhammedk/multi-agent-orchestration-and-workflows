import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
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
const ethanSpecialist: Agent = { id: 'web-mentor', name: 'Ethan', role: 'PDF RAG Agent' }
const pdfQuestionPattern = /\b(pdf|document|file|attachment|resume|cv|page|pages|section|skill|skills|experience|education|date|dates|name|summary|summarize|extract|listed|mentioned|uploaded)\b/i

function isPdfQuestion(message: string): boolean {
  return pdfQuestionPattern.test(message)
}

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
    // Server history has already been delivered before this browser rendered
    // it, so it must never be treated as a new message animation.
    messages: (conversation.messages ?? []).map((message) => ({
      ...message,
      hasRevealed: message.hasRevealed ?? !message.streaming,
    })),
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
  const [pendingPdfAgentSwitch, setPendingPdfAgentSwitch] = useState<string | null>(null)
  const { consumeTokensForMessage, consumeTokensForResponse } = useTokens()

  const inputRef = useRef<ChatInputHandle>(null)
  const sidebarToggleRef = useRef<HTMLButtonElement>(null)
  const agentPanelToggleRef = useRef<HTMLButtonElement>(null)
  const streamControllerRef = useRef<AbortController | null>(null)
  const streamedContentRef = useRef<string>('')
  const focusFrameRef = useRef<number | null>(null)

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
      if (focusFrameRef.current !== null) cancelAnimationFrame(focusFrameRef.current)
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

  const markMessageRevealed = useCallback((messageId: string) => {
    setConversations((current) => current.map((conversation) => ({
      ...conversation,
      messages: conversation.messages.map((message) =>
        message.id === messageId && !message.hasRevealed
          ? { ...message, hasRevealed: true }
          : message,
      ),
    })))
  }, [])

  const finalizePendingReveals = useCallback((conversationId?: string | null) => {
    if (!conversationId) return
    setConversations((current) => current.map((conversation) =>
      conversation.id !== conversationId
        ? conversation
        : {
            ...conversation,
            messages: conversation.messages.map((message) =>
              message.role === 'assistant' && !message.hasRevealed
                ? { ...message, hasRevealed: true }
                : message,
            ),
          },
    ))
  }, [])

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
      let conversation = { ...created, id: sessionId, title: upload.file_name, specialist: ethanSpecialist }
      if (sessionId !== created.id) {
        conversation = normalizeConversation(await getConversation(sessionId))
      }
      conversation = { ...conversation, specialist: ethanSpecialist }
      setConversations((current) => [
        conversation,
        ...current.filter(({ id }) => id !== created.id && id !== sessionId),
      ])
      setUploadedPdfs((current) => ({ ...current, [sessionId]: upload }))
      setActiveConversationId(sessionId)
      setLastAgent(ethanSpecialist)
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
      hasRevealed: false,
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
        ? conversation.messages.map((message) =>
            message.id === messageToReplaceId
              ? { ...assistantMessage, hasRevealed: true }
              : message,
          )
        : [
            ...conversation.messages,
            {
              ...assistantMessage,
              // Only the first assistant answer in a conversation can reveal.
              hasRevealed: conversation.messages.some((message) => message.role === 'assistant'),
            },
          ],
    }))

    try {
      const agent = await streamMessage(
        prompt,
        conversationId,
        {
          onChunk: (chunk) => {
            if (streamControllerRef.current !== controller) return
            streamedContentRef.current += chunk
            setWaitingForFirstChunk(false)
          },
          onAgent: (agent) => {
            if (streamControllerRef.current === controller) setLastAgent(agent)
          },
        },
        controller.signal,
      )
      if (streamControllerRef.current !== controller) return
      setLastAgent(agent)
      consumeTokensForResponse(streamedContentRef.current)
      updateConversation(conversationId, (conversation) => ({
        ...conversation,
        specialist: agent,
        messages: conversation.messages.map((message) =>
          message.id === assistantMessageId
            ? { ...message, content: streamedContentRef.current, agent, streaming: false, error: false }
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
      if (streamControllerRef.current === null) {
        focusFrameRef.current = requestAnimationFrame(() => inputRef.current?.focus())
      }
    }
  }

  const handleSendMessage = async (message: string, allowAgentSwitch = false) => {
    if (!activeConversation || streamingConversationId) return
    if (
      uploadedPdfs[activeConversation.id] &&
      activeConversation.specialist.id === ethanSpecialist.id &&
      !isPdfQuestion(message) &&
      !allowAgentSwitch
    ) {
      setPendingPdfAgentSwitch(message)
      return
    }
    setPendingPdfAgentSwitch(null)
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
    finalizePendingReveals(activeConversationId)
    handleStop()
    setInputValue('')
    setPdfUploadError(null)
    setPendingPdfAgentSwitch(null)
    try {
      const conversation = normalizeConversation(await createConversation())
      setConversations((current) => [conversation, ...current])
      setActiveConversationId(conversation.id)
      setLastAgent(null)
      setIsWelcomeView(true)
      focusFrameRef.current = requestAnimationFrame(() => inputRef.current?.focus())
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
    finalizePendingReveals(activeConversationId)
    handleStop()
    setActiveConversationId(chatId)
    setInputValue('')
    setLastAgent(null)
    setPendingPdfAgentSwitch(null)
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
  const activePdf = uploadedPdfs[activeConversation.id] ?? null
  const displayedSpecialist =
    activePdf && activeConversation.specialist.id === ethanSpecialist.id
      ? ethanSpecialist
      : lastAgent ?? activeConversation.specialist ?? getDefaultSpecialist()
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
        <>
          {pendingPdfAgentSwitch ? (
            <div className="mx-auto w-full max-w-[800px] px-3 sm:px-4 md:px-6">
              <div
                className="mb-2 flex flex-wrap items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-sm"
                style={{ background: 'var(--bg-container)', border: '1px solid var(--border-default)' }}
              >
                <span style={{ color: 'var(--text-secondary)' }}>
                  This question is not related to your PDF. Do you want to switch to the best agent?
                </span>
                <span className="flex shrink-0 gap-2">
                  <button
                    className="min-h-9 rounded-lg px-3 text-xs font-semibold"
                    onClick={() => {
                      const message = pendingPdfAgentSwitch
                      updateConversation(activeConversation.id, (conversation) => ({
                        ...conversation,
                        specialist: getDefaultSpecialist(),
                      }))
                      void handleSendMessage(message, true)
                    }}
                    style={{ background: 'var(--accent-main)', color: 'var(--bg-base)' }}
                    type="button"
                  >
                    Switch agent
                  </button>
                  <button
                    className="min-h-9 rounded-lg px-3 text-xs font-semibold"
                    onClick={() => void handleSendMessage(pendingPdfAgentSwitch, true)}
                    style={{ background: 'var(--bg-container-high)', color: 'var(--text-primary)' }}
                    type="button"
                  >
                    Keep Ethan
                  </button>
                </span>
              </div>
            </div>
          ) : null}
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
          uploadedPdf={activePdf}
          value={inputValue}
          />
        </>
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
        onRevealComplete={markMessageRevealed}
        onSuggestedQuestion={handleSendMessage}
        specialist={displayedSpecialist}
        specialistName={displayedSpecialist.name}
        uploadedPdf={activePdf}
      />
    </ChatLayout>
  )
}
