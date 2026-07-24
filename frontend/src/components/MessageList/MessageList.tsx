import { useEffect, useRef } from 'react'
import type { ChatMessage } from '../../types/chat'
import { MessageBubble, type MessageFeedback } from '../MessageBubble'
import { SuggestedQuestions } from '../SuggestedQuestions'

interface MessageListProps {
  conversationId: string
  messages: ChatMessage[]
  specialistName: string
  isTyping: boolean
  onFeedback?: (messageId: string, feedback: MessageFeedback | null) => void
  onRegenerate: (messageId: string) => void
  onSuggestedQuestion: (question: string) => void
}

export function MessageList({
  conversationId,
  messages,
  specialistName,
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
      className="h-full overflow-y-auto scroll-smooth px-4 py-6 md:px-6"
      style={{
        background: 'var(--bg-base)',
        backgroundImage:
          'radial-gradient(ellipse 80% 35% at 50% 0%, rgba(201,168,76,0.04) 0%, transparent 100%)',
      }}
    >
      <div className="mx-auto flex min-h-full w-full max-w-[920px] flex-col">
        {messages.length === 0 && !isTyping ? (
          <SuggestedQuestions onSelect={onSuggestedQuestion} />
        ) : (
          <div className="flex flex-col gap-8">
            {messages.map((message) => (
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
                  message.role === 'assistant'
                    ? () => onRegenerate(message.id)
                    : undefined
                }
                role={message.role}
                isStreaming={message.streaming}
                specialistName={message.agent?.name ?? specialistName}
                timestamp={message.timestamp}
              />
            ))}
          </div>
        )}
        <div aria-hidden="true" className="h-px" ref={bottomRef} />
      </div>
    </div>
  )
}
