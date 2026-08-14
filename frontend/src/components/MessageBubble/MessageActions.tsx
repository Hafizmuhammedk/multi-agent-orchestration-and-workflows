import { RefreshCw, ThumbsDown, ThumbsUp } from 'lucide-react'
import { useState } from 'react'
import { CopyButton } from './CopyButton'

export type MessageFeedback = 'like' | 'dislike'

interface MessageActionsProps {
  content: string
  onFeedback?: (feedback: MessageFeedback | null) => void
  onRegenerate?: () => void
}

export function MessageActions({
  content,
  onFeedback,
  onRegenerate,
}: MessageActionsProps) {
  const [feedback, setFeedback] = useState<MessageFeedback | null>(null)

  const updateFeedback = (nextFeedback: MessageFeedback) => {
    const value = feedback === nextFeedback ? null : nextFeedback
    setFeedback(value)
    onFeedback?.(value)
  }

  return (
    <div
      className="flex items-center gap-0.5 text-xs transition-opacity opacity-85 hover:opacity-100"
    >
      <CopyButton
        className="flex size-8 items-center justify-center rounded-lg text-xs transition-all duration-150"
        showLabel={false}
        style={{ color: 'var(--text-muted)' }}
        text={content}
      />
      <button
        aria-label="Like response"
        aria-pressed={feedback === 'like'}
        className="inline-flex size-8 items-center justify-center rounded-lg text-xs transition-all duration-150 cursor-pointer"
        style={{
          background: feedback === 'like' ? 'var(--accent-bg)' : undefined,
          color: feedback === 'like' ? 'var(--accent-bright)' : 'var(--text-muted)',
        }}
        onMouseEnter={(e) => {
          if (feedback !== 'like') {
            (e.currentTarget as HTMLElement).style.background = 'var(--accent-bg)'
            ;(e.currentTarget as HTMLElement).style.color = 'var(--text-secondary)'
          }
        }}
        onMouseLeave={(e) => {
          if (feedback !== 'like') {
            (e.currentTarget as HTMLElement).style.background = ''
            ;(e.currentTarget as HTMLElement).style.color = 'var(--text-muted)'
          }
        }}
        onClick={() => updateFeedback('like')}
        type="button"
      >
        <ThumbsUp aria-hidden="true" className="size-3.5" />
      </button>
      <button
        aria-label="Dislike response"
        aria-pressed={feedback === 'dislike'}
        className="inline-flex size-8 items-center justify-center rounded-lg text-xs transition-all duration-150 cursor-pointer"
        style={{
          background: feedback === 'dislike' ? 'var(--accent-bg)' : undefined,
          color: feedback === 'dislike' ? 'var(--accent-bright)' : 'var(--text-muted)',
        }}
        onMouseEnter={(e) => {
          if (feedback !== 'dislike') {
            (e.currentTarget as HTMLElement).style.background = 'var(--accent-bg)'
            ;(e.currentTarget as HTMLElement).style.color = 'var(--text-secondary)'
          }
        }}
        onMouseLeave={(e) => {
          if (feedback !== 'dislike') {
            (e.currentTarget as HTMLElement).style.background = ''
            ;(e.currentTarget as HTMLElement).style.color = 'var(--text-muted)'
          }
        }}
        onClick={() => updateFeedback('dislike')}
        type="button"
      >
        <ThumbsDown aria-hidden="true" className="size-3.5" />
      </button>
      {onRegenerate ? (
        <button
          aria-label="Retry response"
          className="ml-2 inline-flex min-h-8 items-center gap-1.5 rounded-lg px-2 text-xs transition-all duration-150 cursor-pointer"
          style={{ color: 'var(--text-muted)' }}
          onMouseEnter={(e) => {
            (e.currentTarget as HTMLElement).style.background = 'var(--accent-bg)'
            ;(e.currentTarget as HTMLElement).style.color = 'var(--text-secondary)'
          }}
          onMouseLeave={(e) => {
            (e.currentTarget as HTMLElement).style.background = ''
            ;(e.currentTarget as HTMLElement).style.color = 'var(--text-muted)'
          }}
          onClick={onRegenerate}
          type="button"
        >
          <RefreshCw aria-hidden="true" className="size-3.5" />
          Retry
        </button>
      ) : null}
    </div>
  )
}
