import { FileText, Image } from 'lucide-react'
import { memo, useEffect, useState } from 'react'
import { MarkdownContent } from './MarkdownContent'
import { MessageActions, type MessageFeedback } from './MessageActions'
import AIOrbFace from '../smoothui/AIOrbFace'
import AILoader from '../smoothui/AILoader'
import type { UploadedAttachment } from '../../types/chat'

export type MessageRole = 'user' | 'assistant'

function formatMessageTime(timestamp?: string) {
  if (!timestamp) return null
  const date = new Date(timestamp)
  if (Number.isNaN(date.getTime())) return null
  return new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(date)
}

function formatFileSize(bytes?: number): string {
  if (!bytes) return ''
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export interface MessageBubbleProps {
  attachments?: UploadedAttachment[]
  content: string
  hasRevealed?: boolean
  isStreaming?: boolean
  isRevealEligible?: boolean
  messageId: string
  role: MessageRole
  specialistName?: string
  timestamp?: string
  onFeedback?: (feedback: MessageFeedback | null) => void
  onRegenerate?: () => void
  onRevealComplete?: (messageId: string) => void
}

/**
 * A completed response has one rendering path: normal Markdown or TextReveal.
 * Stream chunks are intentionally not rendered here.
 */
function ResponseContent({
  content,
  shouldReveal,
}: {
  content: string
  shouldReveal: boolean
}) {
  return (
    <div className="text-sm leading-relaxed">
      <MarkdownContent content={content} shouldReveal={shouldReveal} />
    </div>
  )
}

export const MessageBubble = memo(function MessageBubble({
  attachments = [],
  content,
  hasRevealed = true,
  isStreaming = false,
  isRevealEligible = false,
  messageId,
  role,
  specialistName = 'AI Assistant',
  timestamp,
  onFeedback,
  onRegenerate,
  onRevealComplete,
}: MessageBubbleProps) {
  const [isVisible, setIsVisible] = useState(false)
  const displayTime = formatMessageTime(timestamp)
  const shouldReveal =
    role === 'assistant' &&
    isRevealEligible &&
    Boolean(content) &&
    !isStreaming &&
    !hasRevealed

  useEffect(() => {
    if (role === 'assistant') return
    const frame = requestAnimationFrame(() => setIsVisible(true))
    return () => cancelAnimationFrame(frame)
  }, [role])

  useEffect(() => {
    if (!shouldReveal) return

    // TextReveal animates words with a 15ms stagger and a 350ms duration.
    const wordCount = content.trim().split(/\s+/).filter(Boolean).length
    const timeout = window.setTimeout(
      () => onRevealComplete?.(messageId),
      350 + Math.max(0, wordCount - 1) * 15,
    )
    return () => {
      window.clearTimeout(timeout)
    }
  }, [content, messageId, onRevealComplete, shouldReveal])

  const hasAttachments = attachments.length > 0
  const attachmentList = hasAttachments ? (
    <div className="mb-2.5 flex flex-wrap gap-2">
      {attachments.map((attachment) => {
        const isImage = attachment.mimeType.startsWith('image/')
        const Icon = isImage ? Image : FileText
        const sizeStr = formatFileSize(attachment.size)

        return (
          <span
            className="inline-flex max-w-full items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium backdrop-blur-xs transition-colors"
            key={attachment.id}
            title={attachment.originalName}
            style={{
              background: role === 'user' ? 'rgba(255, 255, 255, 0.15)' : 'var(--bg-container-high)',
              border: '1px solid var(--border-subtle)',
              color: role === 'user' ? 'inherit' : 'var(--text-secondary)',
            }}
          >
            <Icon aria-hidden="true" className="size-3.5 shrink-0 opacity-80" />
            <span className="truncate max-w-[180px]">{attachment.fileName}</span>
            {sizeStr ? <span className="opacity-60 text-[10px]">{sizeStr}</span> : null}
          </span>
        )
      })}
    </div>
  ) : null

  // ── User bubble ───────────────────────────────────────────────────────────
  if (role === 'user') {
    return (
      <article
        className="flex w-full flex-col items-end my-1.5"
        style={{
          opacity: isVisible ? 1 : 0,
          transform: isVisible ? 'translateY(0)' : 'translateY(8px)',
          transition: 'opacity 0.28s cubic-bezier(.23,1,.32,1), transform 0.28s cubic-bezier(.23,1,.32,1)',
        }}
      >
        <div
          className="max-w-[85%] sm:max-w-[72%] rounded-2xl rounded-tr-xs px-4 py-3 text-sm shadow-xs transition-shadow"
          style={{
            background: 'var(--bg-container-high)',
            border: '1px solid var(--border-subtle)',
            color: 'var(--text-primary)',
          }}
        >
          {attachmentList}
          {content ? <MarkdownContent content={content} /> : null}
        </div>
        {displayTime ? (
          <time
            className="mr-1 mt-1 text-[11px] font-mono"
            style={{ color: 'var(--text-muted)', opacity: 0.7 }}
          >
            {displayTime}
          </time>
        ) : null}
      </article>
    )
  }

  // ── Assistant bubble ──────────────────────────────────────────────────────
  return (
    <article
      aria-busy={isStreaming}
      className="flex w-full flex-col items-start my-2"
      style={{
        opacity: 1,
        transform: 'none',
      }}
    >
      {/* AI Specialist Header Row */}
      <div className="mb-2 flex items-center gap-2 px-1">
        <AIOrbFace
          gaze={false}
          size={22}
          state={isStreaming ? 'streaming' : 'done'}
        />
        <span
          className="text-xs font-semibold tracking-tight flex items-center gap-1.5"
          style={{ color: 'var(--text-primary)' }}
        >
          {specialistName}
        </span>
        {displayTime ? (
          <time
            className="text-[11px] font-mono"
            style={{ color: 'var(--text-muted)', opacity: 0.7 }}
          >
            {displayTime}
          </time>
        ) : null}
      </div>

      {/* Assistant Card Body */}
      <div
        aria-live="polite"
        className="group relative w-full max-w-[820px] rounded-2xl p-4 sm:p-5 shadow-xs transition-all duration-200"
        style={{
          background: 'var(--bg-container)',
          border: '1px solid var(--border-default)',
          color: 'var(--text-primary)',
        }}
      >
        {attachmentList}
        {isStreaming ? (
          <div className="py-1">
            <AILoader label="Thinking" showElapsed variant="dots" />
          </div>
        ) : content ? (
          <ResponseContent content={content} shouldReveal={shouldReveal} />
        ) : (
          <div className="py-1">
            <AILoader label="Thinking" showElapsed variant="dots" />
          </div>
        )}

        {!isStreaming && content ? (
          <div className="mt-3 pt-2 border-t border-border-subtle/50 flex items-center justify-between">
            <MessageActions
              content={content}
              onFeedback={onFeedback}
              onRegenerate={onRegenerate}
            />
          </div>
        ) : null}
      </div>
    </article>
  )
})
