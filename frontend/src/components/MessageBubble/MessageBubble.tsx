import { Sparkles } from 'lucide-react'
import { MarkdownContent } from './MarkdownContent'
import {
  MessageActions,
  type MessageFeedback,
} from './MessageActions'

export type MessageRole = 'user' | 'assistant'

export interface MessageBubbleProps {
  content: string
  role: MessageRole
  specialistName?: string
  timestamp?: string
  onFeedback?: (feedback: MessageFeedback | null) => void
  onRegenerate?: () => void
}

export function MessageBubble({
  content,
  role,
  specialistName = 'AI Assistant',
  timestamp,
  onFeedback,
  onRegenerate,
}: MessageBubbleProps) {
  if (role === 'user') {
    return (
      <article className="flex w-full flex-col items-end">
        <div className="max-w-[85%] rounded-2xl rounded-tr-sm border border-outline-variant/70 bg-transparent px-4 py-3 text-on-surface sm:max-w-[75%]">
          <MarkdownContent content={content} />
        </div>
        {timestamp ? (
          <time className="mr-1 mt-1.5 text-[10px] uppercase tracking-wider text-on-surface-variant/60">
            {timestamp}
          </time>
        ) : null}
      </article>
    )
  }

  return (
    <article className="flex w-full flex-col items-start">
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
      <div className="w-full rounded-2xl rounded-tl-sm border border-outline-variant/30 border-l-[3px] border-l-primary-container bg-surface-container-low p-4 shadow-xl sm:max-w-[90%] sm:p-5">
        <MarkdownContent content={content} />
        <MessageActions
          content={content}
          onFeedback={onFeedback}
          onRegenerate={onRegenerate}
        />
      </div>
    </article>
  )
}
