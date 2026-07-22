import { useEffect, useMemo, useRef, useState } from 'react'
import { ChatHeader } from '../components/ChatHeader'
import { ChatInput, type ChatInputHandle } from '../components/ChatInput'
import { MessageList } from '../components/MessageList'
import { Sidebar, type ChatHistoryEntry } from '../components/Sidebar'
import { ChatLayout } from '../layouts/ChatLayout'
import {
  createMockResponse,
  detectMockSpecialist,
  initialConversations,
  specialists,
} from '../services/mockAiService'
import type { ChatMessage, Conversation } from '../types/chat'

function createId(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

function createConversationTitle(message: string) {
  const normalizedMessage = message.replace(/\s+/g, ' ').trim()

  if (!normalizedMessage) {
    return 'New conversation'
  }

  return normalizedMessage.length > 42
    ? `${normalizedMessage.slice(0, 42)}…`
    : normalizedMessage
}

export function ChatPage() {
  const [conversations, setConversations] = useState(initialConversations)
  const [activeConversationId, setActiveConversationId] = useState(
    initialConversations[0].id,
  )
  const [inputValue, setInputValue] = useState('')
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false)
  const [typingConversationIds, setTypingConversationIds] = useState<string[]>(
    [],
  )
  const inputRef = useRef<ChatInputHandle>(null)
  const responseTimers = useRef(
    new Map<string, ReturnType<typeof setTimeout>>(),
  )

  useEffect(
    () => () => {
      responseTimers.current.forEach((timer) => clearTimeout(timer))
      responseTimers.current.clear()
    },
    [],
  )

  const activeConversation =
    conversations.find(
      (conversation) => conversation.id === activeConversationId,
    ) ?? conversations[0]

  const historyEntries = useMemo<ChatHistoryEntry[]>(
    () =>
      conversations.map(({ id, title, group }) => ({ id, title, group })),
    [conversations],
  )

  const isActiveConversationTyping = typingConversationIds.includes(
    activeConversation.id,
  )

  const scheduleMockResponse = (
    conversationId: string,
    prompt: string,
    messageToReplaceId?: string,
  ) => {
    if (responseTimers.current.has(conversationId)) {
      return
    }

    setTypingConversationIds((currentIds) => [
      ...currentIds,
      conversationId,
    ])

    const timer = setTimeout(() => {
      const responseMessage: ChatMessage = {
        id: messageToReplaceId ?? createId('assistant'),
        role: 'assistant',
        content: createMockResponse(prompt, Boolean(messageToReplaceId)),
        timestamp: 'Just now',
      }

      setConversations((currentConversations) =>
        currentConversations.map((conversation) => {
          if (conversation.id !== conversationId) {
            return conversation
          }

          const messages = messageToReplaceId
            ? conversation.messages.map((message) =>
                message.id === messageToReplaceId ? responseMessage : message,
              )
            : [...conversation.messages, responseMessage]

          return { ...conversation, messages }
        }),
      )
      setTypingConversationIds((currentIds) =>
        currentIds.filter((id) => id !== conversationId),
      )
      responseTimers.current.delete(conversationId)
    }, 1000)

    responseTimers.current.set(conversationId, timer)
  }

  const handleSendMessage = (message: string, files: File[] = []) => {
    if (isActiveConversationTyping) {
      return
    }

    const attachmentText = files
      .map((file) => `Attached file: **${file.name}**`)
      .join('\n')
    const content = [message, attachmentText].filter(Boolean).join('\n\n')
    const specialist = detectMockSpecialist(content)
    const userMessage: ChatMessage = {
      id: createId('user'),
      role: 'user',
      content,
      timestamp: 'Just now',
    }

    setConversations((currentConversations) =>
      currentConversations.map((conversation) => {
        if (conversation.id !== activeConversation.id) {
          return conversation
        }

        return {
          ...conversation,
          title:
            conversation.messages.length === 0
              ? createConversationTitle(message || files[0]?.name || '')
              : conversation.title,
          specialist,
          messages: [...conversation.messages, userMessage],
        }
      }),
    )
    setInputValue('')
    scheduleMockResponse(activeConversation.id, message || files[0]?.name || '')
  }

  const handleNewChat = () => {
    const conversation: Conversation = {
      id: createId('conversation'),
      title: 'New conversation',
      group: 'Today',
      specialist: specialists.webMentor,
      messages: [],
    }

    setConversations((currentConversations) => [
      conversation,
      ...currentConversations,
    ])
    setActiveConversationId(conversation.id)
    setInputValue('')
    requestAnimationFrame(() => inputRef.current?.focus())
  }

  const handleDeleteChat = (chatId: string) => {
    const pendingTimer = responseTimers.current.get(chatId)

    if (pendingTimer) {
      clearTimeout(pendingTimer)
      responseTimers.current.delete(chatId)
      setTypingConversationIds((currentIds) =>
        currentIds.filter((id) => id !== chatId),
      )
    }

    const remainingConversations = conversations.filter(
      (conversation) => conversation.id !== chatId,
    )

    if (remainingConversations.length === 0) {
      const replacement: Conversation = {
        id: createId('conversation'),
        title: 'New conversation',
        group: 'Today',
        specialist: specialists.webMentor,
        messages: [],
      }

      setConversations([replacement])
      setActiveConversationId(replacement.id)
      return
    }

    setConversations(remainingConversations)

    if (chatId === activeConversationId) {
      setActiveConversationId(remainingConversations[0].id)
      setInputValue('')
    }
  }

  const handleRegenerate = (messageId: string) => {
    if (isActiveConversationTyping) {
      return
    }

    const messageIndex = activeConversation.messages.findIndex(
      (message) => message.id === messageId,
    )
    const previousUserMessage = activeConversation.messages
      .slice(0, messageIndex)
      .reverse()
      .find((message) => message.role === 'user')

    if (!previousUserMessage) {
      return
    }

    scheduleMockResponse(
      activeConversation.id,
      previousUserMessage.content,
      messageId,
    )
  }

  const handleChatSelect = (chatId: string) => {
    setActiveConversationId(chatId)
    setInputValue('')
  }

  return (
    <ChatLayout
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
          onOpenSidebar={() => setIsMobileSidebarOpen(true)}
          specialist={activeConversation.specialist}
          status={isActiveConversationTyping ? 'connecting' : 'online'}
        />
      }
      isMobileSidebarOpen={isMobileSidebarOpen}
      onMobileSidebarClose={() => setIsMobileSidebarOpen(false)}
      sidebar={
        <Sidebar
          activeChatId={activeConversation.id}
          chats={historyEntries}
          onChatDelete={handleDeleteChat}
          onChatRename={(chatId, title) =>
            setConversations((currentConversations) =>
              currentConversations.map((conversation) =>
                conversation.id === chatId
                  ? { ...conversation, title }
                  : conversation,
              ),
            )
          }
          onChatSelect={handleChatSelect}
          onClose={() => setIsMobileSidebarOpen(false)}
          onNewChat={handleNewChat}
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
