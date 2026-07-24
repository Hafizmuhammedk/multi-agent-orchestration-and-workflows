import { Download, FileText, Sparkles } from 'lucide-react'
import { motion } from 'framer-motion'
import type { Attachment } from '../../types/chat'
import { MarkdownContent } from './MarkdownContent'
import {
  MessageActions,
  type MessageFeedback,
} from './MessageActions'

export type MessageRole = 'user' | 'assistant'

export interface MessageBubbleProps {
  content: string
  attachments?: Attachment[]
  isStreaming?: boolean
  role: MessageRole
  specialistName?: string
  timestamp?: string
  onFeedback?: (feedback: MessageFeedback | null) => void
  onRegenerate?: () => void
}

export function MessageBubble({
  content,
  attachments = [],
  isStreaming = false,
  role,
  specialistName = 'AI Assistant',
  timestamp,
  onFeedback,
  onRegenerate,
}: MessageBubbleProps) {
  if (role === 'user') {
    return (
      <motion.article
        animate={{ opacity: 1, y: 0 }}
        className="flex w-full flex-col items-end"
        initial={{ opacity: 0, y: 5 }}
        transition={{ duration: 0.24, ease: 'easeOut' }}
      >
        <div className="max-w-[85%] rounded-2xl rounded-tr-sm border border-outline-variant bg-surface-container-low px-4 py-3 text-on-surface shadow-sm sm:max-w-[75%]">
          {attachments.length > 0 ? (
            <div className={`grid gap-2 ${content ? 'mb-3' : ''}`}>
              {attachments.map((attachment) =>
                attachment.contentType.startsWith('image/') ? (
                  <a
                    className="block overflow-hidden rounded-lg border border-outline-variant bg-surface-container"
                    href={attachment.url}
                    key={attachment.id}
                    rel="noreferrer"
                    target="_blank"
                  >
                    <img
                      alt={attachment.name}
                      className="max-h-64 w-full object-contain"
                      src={attachment.url}
                    />
                    <span className="block truncate px-2 py-1.5 text-xs text-on-surface-variant">
                      {attachment.name}
                    </span>
                  </a>
                ) : (
                  <a
                    className="flex min-w-52 items-center gap-2 rounded-lg border border-outline-variant bg-surface-container px-3 py-2 text-sm hover:border-primary"
                    href={attachment.url}
                    key={attachment.id}
                    rel="noreferrer"
                    target="_blank"
                  >
                    <FileText aria-hidden="true" className="size-5 shrink-0 text-primary" />
                    <span className="min-w-0 flex-1 truncate">{attachment.name}</span>
                    <Download aria-hidden="true" className="size-4 shrink-0 text-on-surface-variant" />
                  </a>
                ),
              )}
            </div>
          ) : null}
          {content ? <MarkdownContent content={content} /> : null}
        </div>
        {timestamp ? (
          <time className="mr-1 mt-1.5 text-[10px] uppercase tracking-wider text-on-surface-variant/60">
            {timestamp}
          </time>
        ) : null}
      </motion.article>
    )
  }

  return (
    <motion.article
      animate={{ opacity: 1, scale: isStreaming ? 0.99 : 1, y: 0 }}
      aria-busy={isStreaming}
      className="flex w-full flex-col items-start"
      initial={{ opacity: 0, scale: 0.98, y: 5 }}
      transition={{ duration: isStreaming ? 0.24 : 0.3, ease: 'easeOut' }}
    >
      <div className="mb-2 flex items-center gap-1.5 px-1 text-primary">
        <Sparkles aria-hidden="true" className="size-4" fill="currentColor" />
        <span className="text-xs font-semibold uppercase tracking-[0.06em]">
          {specialistName}
        </span>
        {timestamp ? (
          <time className="ml-1 text-[10px] font-normal normal-case tracking-normal text-on-surface-variant/60">
            {timestamp}
          </time>
        ) : null}
      </div>
      <div
        aria-live="polite"
        className={`w-full rounded-2xl rounded-tl-sm border border-outline-variant bg-surface-container p-4 transition-shadow duration-300 sm:max-w-[90%] sm:p-5 ${
          isStreaming ? 'shadow-none' : 'shadow-sm'
        }`}
      >
        {content ? (
          <MarkdownContent content={content} />
        ) : (
          <div
            className="flex min-h-7 items-center gap-3 text-sm text-on-surface-variant"
            role="status"
          >
            <span>{specialistName} is thinking...</span>
            <span aria-hidden="true" className="flex gap-1">
              <span className="size-1.5 animate-bounce rounded-full bg-primary [animation-delay:-0.3s]" />
              <span className="size-1.5 animate-bounce rounded-full bg-primary [animation-delay:-0.15s]" />
              <span className="size-1.5 animate-bounce rounded-full bg-primary" />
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
    </motion.article>
  )
}
