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
      className="mt-3 flex flex-wrap items-center gap-1 pt-2 opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100"
      style={{ borderTop: '1px solid var(--border-subtle)' }}
    >
      <CopyButton
        className="rounded-lg px-2 py-1.5 text-xs transition-all duration-150"
        style={{ color: 'var(--text-muted)' }}
        text={content}
      />
      <button
        aria-label="Like response"
        aria-pressed={feedback === 'like'}
        className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs transition-all duration-150"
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
        <ThumbsUp aria-hidden="true" className="size-4" />
        <span className="hidden sm:inline">Like</span>
      </button>
      <button
        aria-label="Dislike response"
        aria-pressed={feedback === 'dislike'}
        className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs transition-all duration-150"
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
        <ThumbsDown aria-hidden="true" className="size-4" />
        <span className="hidden sm:inline">Dislike</span>
      </button>
      <button
        className="ml-auto inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs transition-all duration-150"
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
        <RefreshCw aria-hidden="true" className="size-4" />
        Regenerate
      </button>
    </div>
  )
}
