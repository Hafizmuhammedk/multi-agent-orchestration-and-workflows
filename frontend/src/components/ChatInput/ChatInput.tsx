import { ArrowUp } from 'lucide-react'
import {
  forwardRef,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  type KeyboardEvent,
} from 'react'

export interface ChatInputHandle {
  focus: () => void
}

export interface ChatInputProps {
  value: string
  disabled?: boolean
  onChange: (value: string) => void
  onSend: (message: string) => void
}

export const ChatInput = forwardRef<ChatInputHandle, ChatInputProps>(
  function ChatInput(
    {
      value,
      disabled = false,
      onChange,
      onSend,
    },
    forwardedRef,
  ) {
    const textareaRef = useRef<HTMLTextAreaElement>(null)
    const canSend = !disabled && Boolean(value.trim())

    useImperativeHandle(
      forwardedRef,
      () => ({
        focus: () => textareaRef.current?.focus(),
      }),
      [],
    )

    useLayoutEffect(() => {
      const textarea = textareaRef.current
      if (!textarea) return
      textarea.style.height = 'auto'
      textarea.style.height = `${Math.min(textarea.scrollHeight, 160)}px`
    }, [value])

    const submitMessage = () => {
      const message = value.trim()
      if (!canSend) return
      onSend(message)
    }

    const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
      if (
        event.key === 'Enter' &&
        !event.shiftKey &&
        !event.nativeEvent.isComposing
      ) {
        event.preventDefault()
        submitMessage()
      }
    }

    return (
      <div
        className="w-full px-3 pb-4 pt-3 sm:px-4 md:px-6 md:pb-5"
        style={{
          background: 'transparent',
          paddingBottom: 'max(1rem, env(safe-area-inset-bottom))',
        }}
      >
        <div className="mx-auto w-full max-w-[920px]">
          {/* Main input container */}
          <div
            className="rounded-2xl p-2 transition-all duration-200"
            style={{
              background: 'var(--bg-container)',
              border: '1px solid var(--border-subtle)',
              boxShadow: 'var(--shadow-card)',
            }}
            onFocusCapture={(e) => {
              const el = e.currentTarget as HTMLElement
              el.style.borderColor = 'var(--border-default)'
              el.style.boxShadow = 'var(--shadow-card), 0 0 0 3px var(--accent-bg)'
            }}
            onBlurCapture={(e) => {
              requestAnimationFrame(() => {
                if (!e.currentTarget.contains(document.activeElement)) {
                  const el = e.currentTarget as HTMLElement
                  el.style.borderColor = 'var(--border-subtle)'
                  el.style.boxShadow = 'var(--shadow-card)'
                }
              })
            }}
          >
            {/* Input row */}
            <div className="flex items-end gap-2 px-2">
              {/* Textarea */}
              <textarea
                aria-label="Message AI Assistant"
                className="max-h-40 min-h-10 flex-1 resize-none overflow-y-auto border-0 bg-transparent px-1 py-2 text-sm leading-6 outline-none sm:text-base"
                disabled={disabled}
                onChange={(event) => onChange(event.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Message AI Assistant..."
                ref={textareaRef}
                rows={1}
                style={{
                  color: 'var(--text-primary)',
                }}
                value={value}
              />

              {/* Send button */}
              <button
                aria-label="Send message"
                className="flex size-10 shrink-0 items-center justify-center rounded-xl shadow-sm transition-all duration-200 disabled:cursor-not-allowed disabled:opacity-35"
                disabled={!canSend}
                onClick={submitMessage}
                onMouseEnter={(e) => {
                  if (canSend) {
                    (e.currentTarget as HTMLElement).style.boxShadow =
                      '0 4px 24px var(--accent-glow)'
                    ;(e.currentTarget as HTMLElement).style.transform = 'translateY(-1px)'
                  }
                }}
                onMouseLeave={(e) => {
                  if (canSend) {
                    (e.currentTarget as HTMLElement).style.boxShadow =
                      '0 4px 16px var(--accent-glow)'
                    ;(e.currentTarget as HTMLElement).style.transform = ''
                  }
                }}
                style={{
                  background: canSend
                    ? 'linear-gradient(135deg, var(--accent-bright) 0%, var(--accent-main) 100%)'
                    : 'var(--bg-container-high)',
                  boxShadow: canSend
                    ? '0 4px 16px var(--accent-glow)'
                    : undefined,
                  color: canSend ? 'var(--bg-base)' : 'var(--text-muted)',
                }}
                title="Send message"
                type="button"
              >
                <ArrowUp aria-hidden="true" className="size-5" />
              </button>
            </div>
          </div>

          {/* Keyboard hints */}
          <div
            className="mt-2 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[10px]"
            style={{ color: 'var(--text-muted)' }}
          >
            <span>
              <kbd className="font-sans" style={{ color: 'var(--text-secondary)' }}>
                Enter
              </kbd>
              {' '}to send
            </span>
            <span aria-hidden="true">·</span>
            <span>
              <kbd className="font-sans" style={{ color: 'var(--text-secondary)' }}>
                Shift + Enter
              </kbd>
              {' '}for a new line
            </span>
            <span aria-hidden="true">·</span>
            <span>AI can make mistakes.</span>
          </div>
        </div>
      </div>
    )
  },
)
