import {
  Bot,
  ChevronDown,
  ChevronUp,
  Loader2,
  MessageSquare,
  Send,
  Sparkles,
} from 'lucide-react'
import { useState, type FormEvent, type KeyboardEvent } from 'react'

interface SidebarAgentInputProps {
  onSendQuery: (query: string) => Promise<void> | void
  isQuerying?: boolean
  disabled?: boolean
  activePdfName?: string | null
  lastResponse?: string | null
}

export function SidebarAgentInput({
  onSendQuery,
  isQuerying = false,
  disabled = false,
  activePdfName,
  lastResponse,
}: SidebarAgentInputProps) {
  const [query, setQuery] = useState('')
  const [isExpanded, setIsExpanded] = useState(true)

  const handleSubmit = (e?: FormEvent) => {
    e?.preventDefault()
    const trimmed = query.trim()
    if (!trimmed || isQuerying || disabled) return

    onSendQuery(trimmed)
    setQuery('')
    setIsExpanded(true)
  }

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSubmit()
    }
  }

  return (
    <section
      className="rounded-xl p-3 transition-all duration-200"
      style={{
        background: 'var(--bg-container)',
        border: '1px solid var(--border-default)',
      }}
    >
      {/* Header */}
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <Bot className="size-3.5 shrink-0" style={{ color: 'var(--accent-bright)' }} />
          <h2
            className="truncate text-xs font-semibold uppercase tracking-[0.08em]"
            style={{ color: 'var(--text-primary)' }}
          >
            Agent & PDF Chat
          </h2>
        </div>
        {activePdfName ? (
          <span
            className="flex items-center gap-1 shrink-0 rounded px-1.5 py-0.5 text-[9px] font-medium"
            style={{
              background: 'rgba(34, 197, 94, 0.1)',
              color: 'var(--color-success)',
              border: '1px solid rgba(34, 197, 94, 0.2)',
            }}
            title={activePdfName}
          >
            <Sparkles className="size-2.5" />
            PDF Ready
          </span>
        ) : (
          <span
            className="shrink-0 rounded px-1.5 py-0.5 text-[9px]"
            style={{ color: 'var(--text-muted)' }}
          >
            Agent Direct
          </span>
        )}
      </div>

      {/* Input Box Form */}
      <form className="relative flex items-center gap-1.5" onSubmit={handleSubmit}>
        <input
          className="w-full rounded-lg px-2.5 py-2 text-xs transition-colors focus:outline-none focus:ring-1"
          disabled={disabled || isQuerying}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={
            disabled
              ? 'Token limit reached...'
              : activePdfName
                ? `Ask Ethan about ${activePdfName.slice(0, 15)}...`
                : 'Ask sidebar agent directly...'
          }
          style={{
            background: 'var(--bg-container-high)',
            border: '1px solid var(--border-subtle)',
            color: 'var(--text-primary)',
          }}
          type="text"
          value={query}
        />
        <button
          aria-label="Send Agent Query"
          className="flex size-8 shrink-0 items-center justify-center rounded-lg transition-all duration-200 disabled:opacity-40"
          disabled={!query.trim() || isQuerying || disabled}
          style={{
            background: query.trim() && !isQuerying && !disabled
              ? 'linear-gradient(135deg, var(--accent-bright) 0%, var(--accent-main) 100%)'
              : 'var(--bg-highest)',
            color: query.trim() && !isQuerying && !disabled ? 'var(--bg-base)' : 'var(--text-muted)',
            boxShadow: query.trim() && !isQuerying ? '0 2px 8px var(--accent-glow)' : undefined,
          }}
          type="submit"
        >
          {isQuerying ? (
            <Loader2 className="size-3.5 animate-spin" />
          ) : (
            <Send className="size-3.5" />
          )}
        </button>
      </form>

      {/* Isolated Response Display Box */}
      {(lastResponse || isQuerying) && (
        <div className="mt-2.5 overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-container-low)] transition-all duration-300">
          <button
            className="flex w-full items-center justify-between gap-1.5 px-2.5 py-1.5 text-[10px] font-medium transition-colors"
            onClick={() => setIsExpanded((prev) => !prev)}
            style={{
              background: 'var(--bg-container-high)',
              color: 'var(--text-secondary)',
            }}
            type="button"
          >
            <span className="flex items-center gap-1 min-w-0 truncate">
              <MessageSquare className="size-3 text-amber-400" />
              Isolated Agent Output
            </span>
            {isExpanded ? <ChevronUp className="size-3 shrink-0" /> : <ChevronDown className="size-3 shrink-0" />}
          </button>

          {isExpanded && (
            <div className="max-h-40 overflow-y-auto p-2.5 text-[11px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              {isQuerying ? (
                <div className="flex items-center gap-2 text-amber-400">
                  <Loader2 className="size-3 animate-spin" />
                  Analyzing query & depleting tokens...
                </div>
              ) : (
                <div className="whitespace-pre-wrap font-sans">{lastResponse}</div>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  )
}
