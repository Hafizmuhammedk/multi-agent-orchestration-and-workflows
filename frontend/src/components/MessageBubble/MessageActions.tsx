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

  const actionClassName =
    'rounded-lg px-2 py-1.5 text-xs text-on-surface-variant hover:bg-surface-container-highest hover:text-primary'

  return (
    <div className="mt-4 flex flex-wrap items-center gap-1 border-t border-outline-variant/30 pt-3">
      <CopyButton className={actionClassName} text={content} />
      <button
        aria-label="Like response"
        aria-pressed={feedback === 'like'}
        className={`${actionClassName} inline-flex items-center gap-1.5 ${
          feedback === 'like' ? 'bg-primary/10 text-primary' : ''
        }`}
        onClick={() => updateFeedback('like')}
        type="button"
      >
        <ThumbsUp aria-hidden="true" className="size-4" />
        <span className="hidden sm:inline">Like</span>
      </button>
      <button
        aria-label="Dislike response"
        aria-pressed={feedback === 'dislike'}
        className={`${actionClassName} inline-flex items-center gap-1.5 ${
          feedback === 'dislike' ? 'bg-primary/10 text-primary' : ''
        }`}
        onClick={() => updateFeedback('dislike')}
        type="button"
      >
        <ThumbsDown aria-hidden="true" className="size-4" />
        <span className="hidden sm:inline">Dislike</span>
      </button>
      <button
        className={`${actionClassName} ml-auto inline-flex items-center gap-1.5`}
        onClick={onRegenerate}
        type="button"
      >
        <RefreshCw aria-hidden="true" className="size-4" />
        Regenerate
      </button>
    </div>
  )
}
