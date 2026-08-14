import { useCallback } from 'react'
import type { Agent, ChatMessage, RagUploadResponse } from '../../types/chat'
import { MessageBubble, type MessageFeedback } from '../MessageBubble'
import { SuggestedQuestions } from '../SuggestedQuestions'
import { AgentWelcomeBanner } from './AgentWelcomeBanner'
import { AIConversation } from '../smoothui'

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
  onRevealComplete: (messageId: string) => void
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
  onRevealComplete,
  onSuggestedQuestion,
}: MessageListProps) {
  const handleRevealComplete = useCallback((messageId: string) => {
    onRevealComplete(messageId)
  }, [onRevealComplete])
  // Calculate contentKey from message count, typing status, and total content length
  const totalLength = messages.reduce((acc, msg) => acc + msg.content.length, 0)
  const contentKey = `${conversationId}-${messages.length}-${isTyping ? 1 : 0}-${totalLength}`
  const firstAssistantMessageId = messages.find((message) => message.role === 'assistant')?.id

  return (
    <div
      className="h-full w-full relative min-h-0 flex-1 flex flex-col overflow-hidden"
      style={{
        background: 'var(--bg-base)',
        backgroundImage:
          'radial-gradient(ellipse 80% 35% at 50% 0%, var(--accent-bg) 0%, transparent 100%)',
      }}
    >
      <AIConversation className="flex-1 h-full w-full" contentKey={contentKey}>
        <div className="mx-auto flex min-h-full w-full max-w-[640px] flex-col px-3 pt-[72px] pb-40 sm:px-6 gap-4">
          {isWelcomeView ? (
            <SuggestedQuestions onSelect={onSuggestedQuestion} />
          ) : (
            <div className="flex flex-col gap-4 pb-4">
              {specialist ? (
                <AgentWelcomeBanner
                  specialist={specialist}
                  uploadedPdf={uploadedPdf}
                />
              ) : null}

              {messages.length === 0 && !isTyping ? (
                <p
                  className="py-8 text-center text-xs tracking-wide"
                  style={{ color: 'var(--text-muted)' }}
                >
                  No messages yet. Ask a question to start the conversation!
                </p>
              ) : (
                messages.map((message, index) => (
                  <MessageBubble
                    attachments={message.attachments}
                    content={message.content}
                    hasRevealed={message.hasRevealed}
                    isStreaming={message.streaming}
                    isRevealEligible={message.id === firstAssistantMessageId}
                    key={message.id}
                    messageId={message.id}
                    onFeedback={
                      onFeedback
                        ? (feedback) => onFeedback(message.id, feedback)
                        : undefined
                    }
                    onRegenerate={
                      message.role === 'assistant' && message.error
                        ? () => onRegenerate(message.id)
                        : undefined
                    }
                    onRevealComplete={handleRevealComplete}
                    role={message.role}
                    specialistName={message.agent?.name ?? specialistName}
                    timestamp={message.timestamp}
                    responseTime={message.responseTime}
                    showTimestamp={index === 0 || index === messages.length - 1}
                  />
                ))
              )}
            </div>
          )}
        </div>
      </AIConversation>
    </div>
  )
}
