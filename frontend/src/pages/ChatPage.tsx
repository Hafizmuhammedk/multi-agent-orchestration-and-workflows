import { useEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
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
import type { APIError, Agent, Conversation, RagUploadResponse } from '../types/chat'

const defaultAgent: Agent = { id: 'course-advisor', name: 'Alex', role: 'Course Advisor' }
const documentAgent: Agent = { id: 'web-mentor', name: 'Ethan', role: 'Document Assistant' }
const sidebarSessionKey = 'ai-assistant-sidebar-open'
const documentsStorageKey = 'ai-assistant-documents'

function id(prefix: string) {
  return `${prefix}-${crypto.randomUUID()}`
}

function titleFrom(message: string) {
  const compact = message.replace(/\s+/g, ' ').trim()
  return compact.length > 42 ? `${compact.slice(0, 42)}…` : compact
}

function messageFor(error: unknown) {
  const apiError = error as APIError
  if (apiError.status === 400) return 'This PDF could not be read.'
  if (apiError.status === 401) return 'You are not authorized to use the assistant.'
  if (apiError.status === 404) return 'This conversation is no longer available.'
  if (apiError.status === 413) return 'PDF must be 10 MB or smaller.'
  if (apiError.status === 502) return 'Document indexing failed. Try again.'
  return apiError.message || 'The assistant is unavailable. Please try again.'
}

function loadDocuments(): Record<string, RagUploadResponse> {
  try { return JSON.parse(localStorage.getItem(documentsStorageKey) ?? '{}') } catch { return {} }
}

export function ChatPage() {
  const [conversations, setConversations] = useState<Conversation[]>([])
  const [activeId, setActiveId] = useState<string | null>(null)
  const [input, setInput] = useState('')
  const [welcome, setWelcome] = useState(true)
  const [sidebarOpen, setSidebarOpen] = useState(() => sessionStorage.getItem(sidebarSessionKey) !== 'false')
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false)
  const [streamingId, setStreamingId] = useState<string | null>(null)
  const [waitingId, setWaitingId] = useState<string | null>(null)
  const [activeAgent, setActiveAgent] = useState<Agent>(defaultAgent)
  const [documents, setDocuments] = useState<Record<string, RagUploadResponse>>(loadDocuments)
  const [uploading, setUploading] = useState(false)
  const [, setUploadProgress] = useState(0)
  const [uploadError, setUploadError] = useState<string | null>(null)
  const abortRef = useRef<AbortController | null>(null)
  const inputRef = useRef<ChatInputHandle>(null)

  useEffect(() => { sessionStorage.setItem(sidebarSessionKey, String(sidebarOpen)) }, [sidebarOpen])
  useEffect(() => { localStorage.setItem(documentsStorageKey, JSON.stringify(documents)) }, [documents])
  useEffect(() => () => abortRef.current?.abort(), [])
  useEffect(() => {
    let cancelled = false
    void getHistory().then(async (history) => {
      if (cancelled) return
      const available = history.length ? history : [await createConversation()]
      if (cancelled) return
      setConversations(available)
      setActiveId(available[0].id)
      setWelcome(available[0].messages.length === 0)
    }).catch(() => setUploadError('Could not load conversations. Check your connection and try again.'))
    return () => { cancelled = true }
  }, [])

  const active = conversations.find((item) => item.id === activeId) ?? conversations[0]
  const update = (conversationId: string, mutate: (item: Conversation) => Conversation) =>
    setConversations((items) => items.map((item) => item.id === conversationId ? mutate(item) : item))
  const history = useMemo<ChatHistoryEntry[]>(() => conversations.map(({ id, title, group, messages }) => ({ id, title, group, timestamp: messages.at(-1)?.timestamp })), [conversations])

  const refreshConversation = async (conversationId: string) => {
    try { const fresh = await getConversation(conversationId); update(conversationId, (current) => fresh.messages.length >= current.messages.length ? fresh : current) } catch { /* optimistic stream remains visible */ }
  }

  const requestResponse = async (conversationId: string, prompt: string) => {
    const assistantId = id('assistant')
    const controller = new AbortController()
    abortRef.current = controller
    setStreamingId(conversationId); setWaitingId(conversationId)
    update(conversationId, (conversation) => ({ ...conversation, messages: [...conversation.messages, { id: assistantId, role: 'assistant', content: '', timestamp: new Date().toISOString(), streaming: true }] }))
    let resolvedAgent: Agent | null = null
    try {
      resolvedAgent = await streamMessage(prompt, conversationId, {
        onChunk: (chunk) => flushSync(() => {
          setWaitingId(null)
          update(conversationId, (conversation) => ({ ...conversation, messages: conversation.messages.map((message) => message.id === assistantId ? { ...message, content: `${message.content}${chunk}` } : message) }))
        }),
        onAgent: (agent) => { resolvedAgent = agent; setActiveAgent(agent) },
        onDone: () => setWaitingId(null),
      }, controller.signal)
      update(conversationId, (conversation) => ({ ...conversation, specialist: resolvedAgent ?? conversation.specialist, messages: conversation.messages.map((message) => message.id === assistantId ? { ...message, agent: resolvedAgent, streaming: false } : message) }))
    } catch (error) {
      const errorText = messageFor(error)
      update(conversationId, (conversation) => ({ ...conversation, messages: conversation.messages.map((message) => message.id === assistantId ? { ...message, content: message.content || errorText, agent: resolvedAgent, streaming: false } : message) }))
    } finally {
      abortRef.current = null; setStreamingId(null); setWaitingId(null)
      void refreshConversation(conversationId)
    }
  }

  const send = (text: string) => {
    if (!active || streamingId || !text.trim()) return
    const prompt = text.trim(); setWelcome(false); setInput('')
    update(active.id, (conversation) => ({ ...conversation, title: conversation.messages.length ? conversation.title : titleFrom(prompt), messages: [...conversation.messages, { id: id('user'), role: 'user', content: prompt, timestamp: new Date().toISOString() }] }))
    void requestResponse(active.id, prompt)
    requestAnimationFrame(() => inputRef.current?.focus())
  }

  const newChat = async () => {
    try { const conversation = await createConversation(); setConversations((items) => [conversation, ...items]); setActiveId(conversation.id); setWelcome(true); setInput(''); requestAnimationFrame(() => inputRef.current?.focus()) } catch (error) { setUploadError(messageFor(error)) }
  }
  const upload = async (file: File) => {
    if (!file.name.toLowerCase().endsWith('.pdf')) { setUploadError('Only PDF files are supported.'); return }
    if (file.size > 10 * 1024 * 1024) { setUploadError('PDF must be 10 MB or smaller.'); return }
    setUploading(true); setUploadProgress(0); setUploadError(null)
    try {
      const conversation = await createConversation(file.name)
      const document = await uploadRagFile(file, conversation.id, setUploadProgress)
      const item = { ...conversation, title: document.file_name, specialist: documentAgent }
      setConversations((items) => [item, ...items.filter((existing) => existing.id !== item.id)])
      setActiveId(item.id); setDocuments((items) => ({ ...items, [item.id]: document })); setWelcome(false)
    } catch (error) { setUploadError(messageFor(error)) } finally { setUploading(false) }
  }
  const removeDocument = () => {
    if (!active) return
    setDocuments((items) => { const next = { ...items }; delete next[active.id]; return next })
  }
  if (!active && conversations.length === 0) return null
  if (!active) return null
  const shownAgent = streamingId === active.id ? activeAgent : active.specialist
  const isStreaming = streamingId === active.id

  return <ChatLayout
    isSidebarOpen={sidebarOpen} isMobileSidebarOpen={mobileSidebarOpen}
    onSidebarClose={() => setSidebarOpen(false)} onMobileSidebarClose={() => setMobileSidebarOpen(false)}
    sidebar={<Sidebar activeChatId={active.id} chats={history} onClose={() => setMobileSidebarOpen(false)} onNewChat={() => void newChat()} onChatSelect={(conversationId) => { setActiveId(conversationId); setWelcome(false); void refreshConversation(conversationId) }} onChatDelete={(conversationId) => { void deleteConversation(conversationId).then(() => { setConversations((items) => items.filter((item) => item.id !== conversationId)); if (activeId === conversationId) setActiveId(conversations.find((item) => item.id !== conversationId)?.id ?? null) }).catch((error) => setUploadError(messageFor(error))) }} onChatRename={(conversationId, title) => { void renameConversation(conversationId, title).then((item) => update(conversationId, () => item)).catch((error) => setUploadError(messageFor(error))) }} />}
    header={<ChatHeader specialist={shownAgent} status={isStreaming ? 'responding' : 'online'} isSidebarOpen={sidebarOpen} onToggleSidebar={() => window.matchMedia('(min-width: 768px)').matches ? setSidebarOpen((open) => !open) : setMobileSidebarOpen((open) => !open)} />}
    composer={<ChatInput ref={inputRef} value={input} onChange={setInput} onSend={send} isStreaming={isStreaming} onStop={() => abortRef.current?.abort()} attachmentName={documents[active.id]?.file_name} onRemoveAttachment={removeDocument} onUploadPdf={(file) => void upload(file)} isUploadingPdf={uploading} error={uploadError} onClearError={() => setUploadError(null)} />}
  >
    <MessageList conversationId={active.id} messages={active.messages} specialist={shownAgent} specialistName={shownAgent.name} uploadedPdf={documents[active.id]} isWelcomeView={welcome} isTyping={waitingId === active.id} onSuggestedQuestion={send} />
  </ChatLayout>
}
