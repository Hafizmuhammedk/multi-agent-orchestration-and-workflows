import { AlertCircle, ArrowUp, FileCheck2, Loader2, Paperclip, Square, X } from 'lucide-react'
import {
  forwardRef,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent,
} from 'react'
import type { RagUploadResponse } from '../../types/chat'

const MAX_PDF_SIZE = 10 * 1024 * 1024

export interface ChatInputHandle {
  focus: () => void
}

export interface ChatInputProps {
  value: string
  disabled?: boolean
  error?: string | null
  isStreaming?: boolean
  isUploadingPdf?: boolean
  pdfUploadProgress?: number
  uploadedPdf?: RagUploadResponse | null
  onChange: (value: string) => void
  onClearError?: () => void
  onSend: (message: string) => void
  onStop?: () => void
  onUploadPdf?: (file: File) => void
}

export const ChatInput = forwardRef<ChatInputHandle, ChatInputProps>(function ChatInput(
  {
    value,
    disabled = false,
    error,
    isStreaming = false,
    isUploadingPdf = false,
    pdfUploadProgress = 0,
    uploadedPdf,
    onChange,
    onClearError,
    onSend,
    onStop,
    onUploadPdf,
  },
  forwardedRef,
) {
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [localError, setLocalError] = useState<string | null>(null)
  const activeError = error ?? localError
  const canSend = !disabled && !isStreaming && Boolean(value.trim())
  const canAttach = !disabled && !isUploadingPdf && !uploadedPdf

  useImperativeHandle(forwardedRef, () => ({ focus: () => textareaRef.current?.focus() }), [])

  useLayoutEffect(() => {
    const textarea = textareaRef.current
    if (!textarea) return
    textarea.style.height = 'auto'
    textarea.style.height = `${Math.min(textarea.scrollHeight, 128)}px`
  }, [value])

  const submitMessage = () => {
    const message = value.trim()
    if (canSend) onSend(message)
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault()
      submitMessage()
    }
  }

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setLocalError(null)
    onClearError?.()
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      setLocalError('Only PDF files are supported.')
      return
    }
    if (file.size > MAX_PDF_SIZE) {
      setLocalError('PDF must be 10 MB or smaller.')
      return
    }
    onUploadPdf?.(file)
  }

  return (
    <div
      className="w-full px-3 pb-3 pt-2 sm:px-4 md:px-6"
      style={{
        background: 'linear-gradient(to top, var(--bg-base) 72%, transparent)',
        paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))',
      }}
    >
      <div className="mx-auto w-full max-w-[800px]">
        {(uploadedPdf || isUploadingPdf) ? (
          <div
            className="mb-2 flex min-h-11 items-center gap-3 rounded-lg px-3 py-2"
            style={{ background: 'var(--bg-container)', color: 'var(--text-secondary)' }}
          >
            {isUploadingPdf ? (
              <Loader2 aria-hidden="true" className="size-4 shrink-0 animate-spin" style={{ color: 'var(--accent-main)' }} />
            ) : (
              <FileCheck2 aria-hidden="true" className="size-4 shrink-0" style={{ color: 'var(--color-success)' }} />
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium" style={{ color: 'var(--text-primary)' }}>
                {uploadedPdf?.file_name ?? 'Uploading PDF…'}
              </p>
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                {isUploadingPdf
                  ? `Uploading and indexing · ${pdfUploadProgress}%`
                  : `Indexed${uploadedPdf?.pages ? ` · ${uploadedPdf.pages} pages` : ''}`}
              </p>
            </div>
          </div>
        ) : null}

        {activeError ? (
          <div
            className="mb-2 flex min-h-11 items-center gap-2 rounded-lg px-3 py-2 text-sm"
            role="alert"
            style={{ background: 'rgba(239, 68, 68, 0.1)', color: 'var(--color-danger)' }}
          >
            <AlertCircle aria-hidden="true" className="size-4 shrink-0" />
            <span className="min-w-0 flex-1">{activeError}</span>
            <button
              aria-label="Dismiss PDF error"
              className="flex size-8 shrink-0 items-center justify-center rounded-lg"
              onClick={() => {
                setLocalError(null)
                onClearError?.()
              }}
              type="button"
            >
              <X aria-hidden="true" className="size-4" />
            </button>
          </div>
        ) : null}

        <div
          className="rounded-xl p-1.5 focus-within:outline focus-within:outline-2 focus-within:outline-offset-2"
          style={{
            background: 'var(--bg-container)',
            boxShadow: '0 8px 28px rgba(0, 0, 0, 0.24)',
            outlineColor: 'var(--accent-main)',
          }}
        >
          <div className="flex items-end gap-1.5">
            <input
              accept="application/pdf,.pdf"
              className="sr-only"
              disabled={!canAttach}
              onChange={handleFileChange}
              ref={fileInputRef}
              type="file"
            />
            <button
              aria-label={uploadedPdf ? 'A PDF is already attached to this conversation' : 'Attach PDF'}
              className="flex size-11 shrink-0 items-center justify-center rounded-lg disabled:cursor-not-allowed disabled:opacity-40"
              disabled={!canAttach}
              onClick={() => fileInputRef.current?.click()}
              title={uploadedPdf ? 'One PDF per conversation is currently supported' : 'Attach PDF (10 MB maximum)'}
              type="button"
            >
              <Paperclip aria-hidden="true" className="size-5" />
            </button>
            <textarea
              aria-label="Message AI Assistant"
              className="max-h-32 min-h-11 flex-1 resize-none overflow-y-auto border-0 bg-transparent px-1 py-2.5 text-base leading-6 outline-none"
              disabled={disabled}
              onChange={(event) => onChange(event.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Ask about courses, fees, or your PDF…"
              ref={textareaRef}
              rows={1}
              style={{ color: 'var(--text-primary)' }}
              value={value}
            />
            {isStreaming ? (
              <button
                aria-label="Stop generating"
                className="flex size-11 shrink-0 items-center justify-center rounded-lg"
                onClick={onStop}
                style={{ background: 'var(--accent-main)', color: 'var(--bg-base)' }}
                title="Stop generating"
                type="button"
              >
                <Square aria-hidden="true" className="size-4" fill="currentColor" />
              </button>
            ) : (
              <button
                aria-label="Send message"
                className="flex size-11 shrink-0 items-center justify-center rounded-lg disabled:cursor-not-allowed disabled:opacity-35"
                disabled={!canSend}
                onClick={submitMessage}
                style={{
                  background: canSend ? 'var(--accent-main)' : 'var(--bg-container-high)',
                  color: canSend ? 'var(--bg-base)' : 'var(--text-muted)',
                }}
                title="Send message"
                type="button"
              >
                <ArrowUp aria-hidden="true" className="size-5" />
              </button>
            )}
          </div>
        </div>
        <p className="mt-1.5 text-center text-[11px]" style={{ color: 'var(--text-muted)' }}>
          Enter to send · Shift + Enter for a new line
        </p>
      </div>
    </div>
  )
})
