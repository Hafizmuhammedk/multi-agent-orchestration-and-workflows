import { FileText, Image } from 'lucide-react'
import { useEffect, useState } from 'react'
import { MarkdownContent } from './MarkdownContent'
import { MessageActions, type MessageFeedback } from './MessageActions'
import SiriOrb from '../smoothui/SiriOrb'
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
  isStreaming?: boolean
  role: MessageRole
  specialistName?: string
  timestamp?: string
  onFeedback?: (feedback: MessageFeedback | null) => void
  onRegenerate?: () => void
}

/**
 * StreamingContent renders assistant message text.
 * During streaming, MarkdownContent renders plain text (no animation).
 * Once streaming completes, isStreaming=false triggers the TextReveal
 * blur-reveal animation once for the final, complete message.
 */
function StreamingContent({
  content,
  isStreaming,
}: {
  content: string
  isStreaming: boolean
}) {
  return (
    <div className="text-sm leading-relaxed">
      <MarkdownContent content={content} isStreaming={isStreaming} />
    </div>
  )
}

export function MessageBubble({
  attachments = [],
  content,
  isStreaming = false,
  role,
  specialistName = 'AI Assistant',
  timestamp,
  onFeedback,
  onRegenerate,
}: MessageBubbleProps) {
  const [isVisible, setIsVisible] = useState(false)
  const displayTime = formatMessageTime(timestamp)

  useEffect(() => {
    requestAnimationFrame(() => setIsVisible(true))
  }, [])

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
        opacity: isVisible ? 1 : 0,
        transform: isVisible ? 'translateY(0)' : 'translateY(8px)',
        transition: 'opacity 0.32s cubic-bezier(.23,1,.32,1), transform 0.32s cubic-bezier(.23,1,.32,1)',
      }}
    >
      {/* AI Specialist Header Row */}
      <div className="mb-2 flex items-center gap-2 px-1">
        <SiriOrb size="22px" state={isStreaming ? 'streaming' : 'done'} />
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
        {content ? (
          <>
            <StreamingContent content={content} isStreaming={isStreaming} />
            {isStreaming && <span className="streaming-cursor" aria-hidden="true" />}
          </>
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
}
