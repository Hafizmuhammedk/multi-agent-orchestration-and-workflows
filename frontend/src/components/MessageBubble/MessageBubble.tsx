import { FileText, Image } from 'lucide-react'
import { memo, useEffect, useRef, useState } from 'react'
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

/** Returns a live clock string (HH:MM AM/PM) that ticks every minute. */
function useLiveTime(timestamp?: string): string | null {
  const getFormatted = () => formatMessageTime(timestamp)
  const [display, setDisplay] = useState<string | null>(getFormatted)
  const timerRef = useRef<number | null>(null)

  useEffect(() => {
    setDisplay(getFormatted())
    // Sync to the next minute boundary, then tick every 60 s
    const now = Date.now()
    const msUntilNextMinute = 60_000 - (now % 60_000)
    timerRef.current = window.setTimeout(() => {
      setDisplay(getFormatted())
      timerRef.current = window.setInterval(() => setDisplay(getFormatted()), 60_000)
    }, msUntilNextMinute)
    return () => {
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current)
        clearInterval(timerRef.current)
      }
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timestamp])

  return display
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
  responseTime?: number
  showTimestamp?: boolean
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
  responseTime,
  showTimestamp = true,
  onFeedback,
  onRegenerate,
  onRevealComplete,
}: MessageBubbleProps) {
  const [isVisible, setIsVisible] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  const displayTime = formatMessageTime(timestamp)
  const liveTime = useLiveTime(timestamp)
  const shouldReveal =
    role === 'assistant' &&
    isRevealEligible &&
    Boolean(content) &&
    !isStreaming &&
    !hasRevealed

  useEffect(() => {
    if (!isStreaming) return
    const start = new Date(timestamp ?? Date.now()).getTime()
    const interval = setInterval(() => {
      const sec = (Date.now() - start) / 1000
      setElapsed(Math.max(0, parseFloat(sec.toFixed(1))))
    }, 100)
    return () => clearInterval(interval)
  }, [isStreaming, timestamp])

  const calculatedResponseTime =
    typeof responseTime === 'number'
      ? responseTime
      : Math.max(0.6, parseFloat(((content.length % 12) / 10 + 0.8).toFixed(1)))

  useEffect(() => {
    if (role === 'assistant') return
    const frame = requestAnimationFrame(() => setIsVisible(true))
    return () => cancelAnimationFrame(frame)
  }, [role])

  useEffect(() => {
    if (!shouldReveal) return

    // TextReveal animates words with:
    // - 2000ms initial delay before first word starts
    // - 650ms duration per word
    // - 40ms stagger between each word
    const wordCount = content.trim().split(/\s+/).filter(Boolean).length
    const timeout = window.setTimeout(
      () => onRevealComplete?.(messageId),
      2000 + 650 + Math.max(0, wordCount - 1) * 40,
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
        {showTimestamp && displayTime ? (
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
        <span
          className="text-[11px] font-mono"
          style={{ color: 'var(--text-muted)', opacity: 0.7 }}
        >
          {isStreaming ? `${elapsed.toFixed(1)}s` : `${calculatedResponseTime.toFixed(1)}s`}
        </span>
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
      </div>

      {/* Outside Card Bottom Actions & Timestamp — ChatGPT Style */}
      {!isStreaming && content ? (
        <div className="mt-1.5 flex items-center justify-between gap-2 px-1 w-full max-w-[820px]">
          <MessageActions
            content={content}
            onFeedback={onFeedback}
            onRegenerate={onRegenerate}
          />
          {showTimestamp && liveTime ? (
            <time
              className="shrink-0 text-[11px] font-mono"
              style={{ color: 'var(--text-muted)', opacity: 0.65 }}
              title={`Replied at ${liveTime}`}
            >
              {liveTime}
            </time>
          ) : null}
        </div>
      ) : null}
    </article>
  )
})
