import { useEffect, useRef } from 'react'
import type { Agent, ChatMessage, RagUploadResponse } from '../../types/chat'
import { MessageBubble, type MessageFeedback } from '../MessageBubble'
import { SuggestedQuestions } from '../SuggestedQuestions'
import { AgentWelcomeBanner } from './AgentWelcomeBanner'

interface MessageListProps {
  conversationId: string
  messages: ChatMessage[]
  specialistName: string
  specialist?: Agent
  uploadedPdf?: RagUploadResponse | null
  isWelcomeView?: boolean
  isTyping: boolean
  onFeedback?: (messageId: string, feedback: MessageFeedback | null) => void
  onRegenerate: (messageId: string) => void
  onSuggestedQuestion: (question: string) => void
}

export function MessageList({
  conversationId,
  messages,
  specialistName,
  specialist,
  uploadedPdf,
  isWelcomeView = false,
  isTyping,
  onFeedback,
  onRegenerate,
  onSuggestedQuestion,
}: MessageListProps) {
  const bottomRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [conversationId, messages, isTyping])

  return (
    <div
      className="h-full overflow-y-auto scroll-smooth px-3 py-4 sm:px-4 md:px-6"
      style={{
        background: 'var(--bg-base)',
        backgroundImage:
          'radial-gradient(ellipse 80% 35% at 50% 0%, var(--accent-bg) 0%, transparent 100%)',
      }}
    >
      <div className="mx-auto flex min-h-full w-full max-w-[800px] flex-col">
        {isWelcomeView ? (
          <SuggestedQuestions onSelect={onSuggestedQuestion} />
        ) : (
          <div className="flex flex-col gap-4">
            {specialist ? (
              <AgentWelcomeBanner
                specialist={specialist}
                uploadedPdf={uploadedPdf}
              />
            ) : null}

            {messages.length === 0 && !isTyping ? (
              <p
                className="py-4 text-center text-xs"
                style={{ color: 'var(--text-muted)' }}
              >
                No messages yet. Ask a question to start the conversation!
              </p>
            ) : (
              messages.map((message) => (
                <MessageBubble
                  content={message.content}
                  key={message.id}
                  onFeedback={
                    onFeedback
                      ? (feedback) => onFeedback(message.id, feedback)
                      : undefined
                  }
                  attachments={message.attachments}
                  onRegenerate={
                    message.role === 'assistant' && message.error
                      ? () => onRegenerate(message.id)
                      : undefined
                  }
                  role={message.role}
                  isStreaming={message.streaming}
                  specialistName={message.agent?.name ?? specialistName}
                  timestamp={message.timestamp}
                />
              ))
            )}
          </div>
        )}
        <div aria-hidden="true" className="h-px" ref={bottomRef} />
      </div>
    </div>
  )
}
