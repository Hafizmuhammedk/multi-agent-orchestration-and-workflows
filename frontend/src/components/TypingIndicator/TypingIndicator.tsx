import { Sparkles } from 'lucide-react'

interface TypingIndicatorProps {
  specialistName: string
}

export function TypingIndicator({ specialistName }: TypingIndicatorProps) {
  return (
    <div className="flex w-full flex-col items-start" role="status">
      <div
        className="mb-2 flex items-center gap-1.5 px-1"
        style={{ color: 'var(--accent-main)' }}
      >
        <Sparkles aria-hidden="true" className="size-4" fill="currentColor" />
        <span className="text-xs font-semibold uppercase tracking-[0.06em]">
          {specialistName}
        </span>
      </div>
      <div className="flex items-center gap-3 rounded-2xl rounded-tl-sm border border-outline-variant bg-surface-container px-4 py-3 text-sm text-on-surface-variant shadow-sm">
        <span>{specialistName} is thinking...</span>
        <span className="flex gap-1" aria-hidden="true">
          <span className="size-1.5 animate-bounce rounded-full [animation-delay:-0.3s]" style={{ background: 'var(--accent-main)' }} />
          <span className="size-1.5 animate-bounce rounded-full [animation-delay:-0.15s]" style={{ background: 'var(--accent-main)' }} />
          <span className="size-1.5 animate-bounce rounded-full" style={{ background: 'var(--accent-main)' }} />
        </span>
      </div>
    </div>
  )
}
