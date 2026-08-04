import { ArrowUp, Paperclip, Square, X } from 'lucide-react'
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
  isStreaming?: boolean
  onStop?: () => void
  attachmentName?: string
  onRemoveAttachment?: () => void
  onUploadPdf?: (file: File) => void
  isUploadingPdf?: boolean
  error?: string | null
  onClearError?: () => void
}

export const ChatInput = forwardRef<ChatInputHandle, ChatInputProps>(
  function ChatInput(
    {
      value,
      disabled = false,
      onChange,
      onSend,
      isStreaming = false,
      onStop,
      attachmentName,
      onRemoveAttachment,
      onUploadPdf,
      isUploadingPdf = false,
      error,
      onClearError,
    },
    forwardedRef,
  ) {
    const textareaRef = useRef<HTMLTextAreaElement>(null)
    const fileInputRef = useRef<HTMLInputElement>(null)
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
        <div className="mx-auto w-full max-w-[800px]">
          {attachmentName ? (
            <div className="mb-2 flex min-h-11 items-center gap-2 rounded-lg px-3 text-xs" style={{ background: 'var(--bg-container-high)', color: 'var(--text-secondary)' }}>
              <Paperclip aria-hidden="true" className="size-4 shrink-0" />
              <span className="min-w-0 flex-1 truncate" title={attachmentName}>{attachmentName}</span>
              <span className="shrink-0" style={{ color: 'var(--color-success)' }}>Indexed</span>
              <button aria-label="Hide attached PDF from this device" className="flex size-9 items-center justify-center rounded-md" onClick={onRemoveAttachment} title="Hide local attachment" type="button">
                <X aria-hidden="true" className="size-4" />
              </button>
            </div>
          ) : null}
          {error ? <div className="mb-2 flex min-h-11 items-center gap-2 rounded-lg px-3 text-xs" role="alert" style={{ background: 'rgba(239, 68, 68, 0.12)', color: 'var(--color-danger)' }}><span className="min-w-0 flex-1">{error}</span><button aria-label="Dismiss error" className="flex size-9 items-center justify-center" onClick={onClearError} type="button"><X aria-hidden="true" className="size-4" /></button></div> : null}
          <input accept="application/pdf,.pdf" className="sr-only" onChange={(event) => { const file = event.target.files?.[0]; if (file) onUploadPdf?.(file); event.currentTarget.value = '' }} ref={fileInputRef} type="file" />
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
              <button aria-label="Attach PDF" className="flex size-11 shrink-0 items-center justify-center rounded-lg" disabled={isUploadingPdf || isStreaming} onClick={() => fileInputRef.current?.click()} style={{ color: 'var(--text-secondary)' }} title="Attach PDF" type="button">
                <Paperclip aria-hidden="true" className="size-5" />
              </button>
              {/* Textarea */}
              <textarea
                aria-label="Message AI Assistant"
                className="max-h-40 min-h-10 flex-1 resize-none overflow-y-auto border-0 bg-transparent px-1 py-2 text-sm leading-6 outline-none sm:text-base"
                disabled={disabled || isStreaming}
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

              {isStreaming ? (
                <button aria-label="Stop generating" className="flex size-11 shrink-0 items-center justify-center rounded-lg" onClick={onStop} style={{ background: 'var(--color-danger)', color: 'white' }} title="Stop generating" type="button">
                  <Square aria-hidden="true" className="size-4 fill-current" />
                </button>
              ) : null}
              {/* Send button */}
              <button
                aria-label="Send message"
                className="flex size-11 shrink-0 items-center justify-center rounded-lg shadow-sm transition-all duration-200 disabled:cursor-not-allowed disabled:opacity-35"
                disabled={!canSend || isUploadingPdf}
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
