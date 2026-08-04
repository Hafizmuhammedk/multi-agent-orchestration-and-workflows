import { FileText, Image } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { AIBrainIcon } from '../icons/AIBrainIcon'
import { MarkdownContent } from './MarkdownContent'
import {
  MessageActions,
  type MessageFeedback,
} from './MessageActions'
import type { UploadedAttachment } from '../../types/chat'

export type MessageRole = 'user' | 'assistant'

function formatMessageTime(timestamp?: string) {
  if (!timestamp) return null
  const date = new Date(timestamp)
  if (Number.isNaN(date.getTime())) return null
  return new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(date)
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
 * StreamingContent renders assistant message text with a typewriter/fade-in
 * effect while streaming. Each new chunk of content fades in smoothly.
 * Uses a React ref to detect new content and apply a CSS animation class.
 */
function StreamingContent({
  content,
  isStreaming,
}: {
  content: string
  isStreaming: boolean
}) {
  const containerRef = useRef<HTMLDivElement>(null)
  const prevLengthRef = useRef(content.length)

  useEffect(() => {
    if (!isStreaming || !containerRef.current) return
    if (content.length > prevLengthRef.current) {
      // Briefly add class to trigger CSS fade-in on the text node
      const el = containerRef.current
      el.classList.remove('stream-chunk')
      // force reflow so animation restarts
      void el.offsetHeight
      el.classList.add('stream-chunk')
      prevLengthRef.current = content.length
    }
  }, [content, isStreaming])

  return (
    <div ref={containerRef}>
      <MarkdownContent content={content} />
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
    // Trigger entrance animation after mount
    requestAnimationFrame(() => setIsVisible(true))
  }, [])

  const hasAttachments = attachments.length > 0
  const attachmentList = hasAttachments ? (
    <div className="mb-3 flex flex-wrap gap-2">
      {attachments.map((attachment) => {
        const isImage = attachment.mimeType.startsWith('image/')
        const Icon = isImage ? Image : FileText

        return (
          <span
            className="inline-flex max-w-full items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs"
            key={attachment.id}
            title={attachment.originalName}
            style={{
              background: 'var(--bg-container-high)',
              border: '1px solid var(--border-subtle)',
              color: 'var(--text-secondary)',
            }}
          >
            <Icon aria-hidden="true" className="size-3.5 shrink-0" />
            <span className="truncate">{attachment.fileName}</span>
          </span>
        )
      })}
    </div>
  ) : null

  if (role === 'user') {
    return (
      <article
        className="flex w-full flex-col items-end"
        style={{
          opacity: isVisible ? 1 : 0,
          transform: isVisible ? 'translateY(0)' : 'translateY(8px)',
          transition: 'opacity 0.28s ease, transform 0.28s ease',
        }}
      >
        <div
        className="max-w-[82%] rounded-lg px-3 py-2.5 sm:max-w-[68%]"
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
          className="mr-1 mt-1 text-[10px]"
            style={{ color: 'var(--text-muted)', opacity: 0.6 }}
          >
            {displayTime}
          </time>
        ) : null}
      </article>
    )
  }

  return (
    <article
      aria-busy={isStreaming}
      className="flex w-full flex-col items-start"
      style={{
        opacity: isVisible ? 1 : 0,
        transform: isVisible ? 'translateY(0)' : 'translateY(8px)',
        transition: 'opacity 0.32s ease, transform 0.32s ease',
      }}
    >
      {/* AI label */}
      <div className="mb-1.5 flex items-center gap-1.5 px-1">
        <div
          className="flex size-5 items-center justify-center rounded-md"
          style={{
            background: 'linear-gradient(145deg, #1a2740 0%, #0f1a2e 100%)',
            border: '1px solid var(--border-default)',
            boxShadow: '0 0 8px var(--accent-glow)',
          }}
        >
          <AIBrainIcon size={12} style={{ color: 'var(--brand-icon)' }} />
        </div>
        <span
          className="text-xs font-semibold"
          style={{ color: 'var(--text-secondary)' }}
        >
          {specialistName}
        </span>
        {displayTime ? (
          <time
            className="ml-1 text-[10px] font-normal normal-case tracking-normal"
            style={{ color: 'var(--text-muted)', opacity: 0.7 }}
          >
            {displayTime}
          </time>
        ) : null}
      </div>

      {/* Message bubble */}
      <div
        aria-live="polite"
        className="group w-full rounded-lg px-3 py-2.5 sm:max-w-[760px] sm:px-4 sm:py-3"
        style={{
          background: 'var(--bg-container)',
          color: 'var(--text-primary)',
          transition: 'all 0.3s ease',
        }}
      >
        {attachmentList}
        {content ? (
          <>
            <StreamingContent content={content} isStreaming={isStreaming} />
            {isStreaming && <span className="streaming-cursor" aria-hidden="true" />}
          </>
        ) : (
          <div
            className="flex min-h-7 items-center gap-3 text-sm"
            role="status"
            style={{ color: 'var(--text-secondary)' }}
          >
            <span className="sr-only">Waiting for response</span>
            <span aria-hidden="true" className="flex gap-1">
              <span
                className="dot-1 size-1.5 rounded-full"
                style={{ background: 'var(--accent-main)', display: 'inline-block' }}
              />
              <span
                className="dot-2 size-1.5 rounded-full"
                style={{ background: 'var(--accent-main)', display: 'inline-block' }}
              />
              <span
                className="dot-3 size-1.5 rounded-full"
                style={{ background: 'var(--accent-main)', display: 'inline-block' }}
              />
            </span>
          </div>
        )}
        {!isStreaming && content ? (
          <MessageActions
            content={content}
            onFeedback={onFeedback}
            onRegenerate={onRegenerate}
          />
        ) : null}
      </div>
    </article>
  )
}
