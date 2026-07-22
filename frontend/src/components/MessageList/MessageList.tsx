import { useEffect, useRef } from 'react'
import type { ChatMessage } from '../../types/chat'
import { MessageBubble, type MessageFeedback } from '../MessageBubble'
import { SuggestedQuestions } from '../SuggestedQuestions'
import { TypingIndicator } from '../TypingIndicator'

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
    <div className="h-full overflow-y-auto scroll-smooth px-4 py-6 [scrollbar-color:#33343c_transparent] [scrollbar-width:thin] md:px-6">
      <div className="mx-auto flex min-h-full w-full max-w-[800px] flex-col">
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
                onRegenerate={
                  message.role === 'assistant'
                    ? () => onRegenerate(message.id)
                    : undefined
                }
                role={message.role}
                specialistName={message.agent?.name ?? specialistName}
                timestamp={message.timestamp}
              />
            ))}
            {isTyping ? (
              <TypingIndicator specialistName={specialistName} />
            ) : null}
          </div>
        )}
        <div aria-hidden="true" className="h-px" ref={bottomRef} />
      </div>
    </div>
  )
}
