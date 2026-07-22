import { Sparkles } from 'lucide-react'

interface TypingIndicatorProps {
  specialistName: string
}

export function TypingIndicator({ specialistName }: TypingIndicatorProps) {
  return (
    <div className="flex w-full flex-col items-start" role="status">
      <div className="mb-2 flex items-center gap-1.5 px-1 text-primary">
        <Sparkles aria-hidden="true" className="size-4" fill="currentColor" />
        <span className="text-xs font-semibold uppercase tracking-[0.06em]">
          {specialistName}
        </span>
      </div>
      <div className="flex items-center gap-3 rounded-2xl rounded-tl-sm border border-outline-variant/30 border-l-[3px] border-l-primary-container bg-surface-container-low px-4 py-3 text-sm text-on-surface-variant shadow-xl">
        <span>AI is thinking...</span>
        <span className="flex gap-1" aria-hidden="true">
          <span className="size-1.5 animate-bounce rounded-full bg-primary [animation-delay:-0.3s]" />
          <span className="size-1.5 animate-bounce rounded-full bg-primary [animation-delay:-0.15s]" />
          <span className="size-1.5 animate-bounce rounded-full bg-primary" />
        </span>
      </div>
    </div>
  )
}
