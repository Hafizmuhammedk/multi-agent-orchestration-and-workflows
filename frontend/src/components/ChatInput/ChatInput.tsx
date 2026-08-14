import { AlertCircle, ArrowUp, FileCheck2, Loader2, Plus, Square, X } from 'lucide-react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  forwardRef,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent,
} from 'react'
import type { Agent, RagUploadResponse } from '../../types/chat'
import { specialistDefinitions } from '../../types/agent'
import { AgentPickerMenu } from './AgentPickerMenu'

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
  hasPdf?: boolean
  onChange: (value: string) => void
  onClearError?: () => void
  onSend: (message: string) => void
  onStop?: () => void
  onUploadPdf?: (file: File) => void
  onRemovePdf?: () => void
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
    hasPdf = false,
    onChange,
    onClearError,
    onSend,
    onStop,
    onUploadPdf,
    onRemovePdf,
  },
  forwardedRef,
) {
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [localError, setLocalError] = useState<string | null>(null)
  const [showConfirmRemove, setShowConfirmRemove] = useState(false)
  const [showAgentPicker, setShowAgentPicker] = useState(false)
  const [agentQuery, setAgentQuery] = useState('')
  const [selectedAgentIndex, setSelectedAgentIndex] = useState(0)

  const activeError = error ?? localError
  const canSend = !disabled && !isStreaming && Boolean(value.trim())
  const canAttach = !disabled && !isUploadingPdf && !uploadedPdf

  const baseAgents = useMemo(() => {
    return specialistDefinitions.filter(
      (agent) => agent.id !== 'web-mentor' || hasPdf,
    )
  }, [hasPdf])

  const filteredAgents = useMemo(() => {
    const q = agentQuery.trim().toLowerCase()
    if (!q) return baseAgents
    return baseAgents.filter((agent) => {
      const nameMatch = agent.name.toLowerCase().includes(q)
      const roleMatch = agent.role.toLowerCase().includes(q)
      const idMatch = agent.id.toLowerCase().includes(q)
      const handlesMatch = (agent as any).handles?.some((h: string) =>
        h.toLowerCase().includes(q),
      )
      return nameMatch || roleMatch || idMatch || handlesMatch
    })
  }, [baseAgents, agentQuery])

  useImperativeHandle(forwardedRef, () => ({ focus: () => textareaRef.current?.focus() }), [])

  useLayoutEffect(() => {
    const textarea = textareaRef.current
    if (!textarea) return
    textarea.style.height = 'auto'
    textarea.style.height = `${Math.min(textarea.scrollHeight, 128)}px`
  }, [value])

  const submitMessage = () => {
    const message = value.trim()
    if (canSend) {
      setShowAgentPicker(false)
      setAgentQuery('')
      onSend(message)
    }
  }

  const handleAgentSelect = (agent: Agent) => {
    setShowAgentPicker(false)
    setAgentQuery('')
    const trimmed = value.trimStart()
    let nextValue = `@${agent.name} `
    if (trimmed.startsWith('/')) {
      const parts = trimmed.split(' ')
      if (parts.length > 1) {
        nextValue = `@${agent.name} ${parts.slice(1).join(' ')}`
      }
    }
    onChange(nextValue)
    requestAnimationFrame(() => {
      textareaRef.current?.focus()
      const len = nextValue.length
      textareaRef.current?.setSelectionRange(len, len)
    })
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (showAgentPicker) {
      if (event.key === 'Escape') {
        event.preventDefault()
        setShowAgentPicker(false)
        return
      }
      if (event.key === 'ArrowDown') {
        event.preventDefault()
        if (filteredAgents.length > 0) {
          setSelectedAgentIndex((prev) => (prev + 1) % filteredAgents.length)
        }
        return
      }
      if (event.key === 'ArrowUp') {
        event.preventDefault()
        if (filteredAgents.length > 0) {
          setSelectedAgentIndex((prev) => (prev - 1 + filteredAgents.length) % filteredAgents.length)
        }
        return
      }
      if ((event.key === 'Enter' || event.key === 'Tab') && !event.shiftKey) {
        if (filteredAgents.length > 0) {
          event.preventDefault()
          const chosen = filteredAgents[selectedAgentIndex] ?? filteredAgents[0]
          if (chosen) {
            handleAgentSelect(chosen)
            return
          }
        }
      }
    }

    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault()
      submitMessage()
    }
  }

  const handleChange = (event: ChangeEvent<HTMLTextAreaElement>) => {
    const newValue = event.target.value
    onChange(newValue)

    // Show agent picker when '/' is typed
    const trimmed = newValue.trimStart()
    if (trimmed.startsWith('/')) {
      setShowAgentPicker(true)
      setAgentQuery(trimmed.slice(1))
      setSelectedAgentIndex(0)
    } else if (showAgentPicker) {
      setShowAgentPicker(false)
      setAgentQuery('')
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

  const handleConfirmRemove = () => {
    setShowConfirmRemove(false)
    onRemovePdf?.()
  }

  return (
    <div
      className="w-full px-3 pb-3 pt-2 sm:px-4 md:px-6 pointer-events-auto"
      style={{
        background: 'transparent',
        paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))',
      }}
    >
      <div className="mx-auto w-full max-w-[700px] sm:max-w-[620px] relative">

        {/* ── Agent Picker Menu ─────────────────────────────────────────── */}
        <AgentPickerMenu
          hasPdf={hasPdf}
          isOpen={showAgentPicker}
          onClose={() => setShowAgentPicker(false)}
          onHoverIndex={setSelectedAgentIndex}
          onSelect={handleAgentSelect}
          query={agentQuery}
          selectedIndex={selectedAgentIndex}
        />

        {/* ── PDF Confirm Remove Banner ─────────────────────────────────── */}
        <AnimatePresence>
          {showConfirmRemove && (
            <motion.div
              key="confirm-remove"
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              initial={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.18, ease: [0.23, 1, 0.32, 1] }}
              className="mb-2 flex flex-wrap items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-sm border"
              style={{
                background: 'rgba(239, 68, 68, 0.06)',
                borderColor: 'rgba(239, 68, 68, 0.2)',
              }}
            >
              <span className="flex items-center gap-2 min-w-0 text-xs" style={{ color: 'var(--text-secondary)' }}>
                <AlertCircle className="size-4 shrink-0" style={{ color: 'var(--color-danger)' }} aria-hidden="true" />
                Are you sure you want to remove this PDF? You will need to re-upload to ask PDF questions.
              </span>
              <span className="flex shrink-0 gap-2">
                <button
                  className="min-h-8 rounded-lg px-3 text-xs font-semibold transition-colors"
                  onClick={() => setShowConfirmRemove(false)}
                  style={{ background: 'var(--bg-container-high)', color: 'var(--text-primary)' }}
                  type="button"
                >
                  Cancel
                </button>
                <button
                  className="min-h-8 rounded-lg px-3 text-xs font-semibold transition-colors"
                  onClick={handleConfirmRemove}
                  style={{ background: 'var(--color-danger)', color: '#fff' }}
                  type="button"
                >
                  Remove PDF
                </button>
              </span>
            </motion.div>
          )}
        </AnimatePresence>

        {/* ── PDF Upload Pill ───────────────────────────────────────────── */}
        {(uploadedPdf || isUploadingPdf) ? (
          <div
            className="mb-2 flex min-h-10 items-center gap-3 rounded-full px-4 py-2 border shadow-xs transition-all"
            style={{
              background: 'var(--bg-container)',
              borderColor: 'var(--border-default)',
              color: 'var(--text-secondary)',
            }}
          >
            {isUploadingPdf ? (
              <Loader2 aria-hidden="true" className="size-4 shrink-0 animate-spin" style={{ color: 'var(--text-secondary)' }} />
            ) : (
              <FileCheck2 aria-hidden="true" className="size-4 shrink-0" style={{ color: 'var(--color-success)' }} />
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-medium" style={{ color: 'var(--text-primary)' }}>
                {uploadedPdf?.file_name ?? 'Uploading PDF…'}
              </p>
              <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                {isUploadingPdf
                  ? `Uploading and indexing · ${pdfUploadProgress}%`
                  : `Indexed${uploadedPdf?.pages ? ` · ${uploadedPdf.pages} pages` : ''}`}
              </p>
            </div>
            {/* Remove button — only shown after successful upload */}
            {uploadedPdf && !isUploadingPdf && onRemovePdf && !showConfirmRemove && (
              <button
                aria-label="Remove uploaded PDF"
                className="flex size-7 shrink-0 items-center justify-center rounded-full transition-all duration-150 hover:scale-110"
                onClick={() => setShowConfirmRemove(true)}
                style={{
                  background: 'rgba(239, 68, 68, 0.1)',
                  border: '1px solid rgba(239, 68, 68, 0.2)',
                  color: 'var(--color-danger)',
                }}
                onMouseEnter={(e) => {
                  (e.currentTarget as HTMLElement).style.background = 'rgba(239, 68, 68, 0.18)'
                }}
                onMouseLeave={(e) => {
                  (e.currentTarget as HTMLElement).style.background = 'rgba(239, 68, 68, 0.1)'
                }}
                title="Remove PDF"
                type="button"
              >
                <X aria-hidden="true" className="size-3.5" />
              </button>
            )}
          </div>
        ) : null}

        {/* ── Error Banner ──────────────────────────────────────────────── */}
        {activeError ? (
          <div
            className="mb-2 flex min-h-10 items-center gap-2 rounded-full px-4 py-2 text-xs border shadow-xs"
            role="alert"
            style={{
              background: 'rgba(239, 68, 68, 0.08)',
              borderColor: 'rgba(239, 68, 68, 0.2)',
              color: 'var(--color-danger)',
            }}
          >
            <AlertCircle aria-hidden="true" className="size-4 shrink-0" />
            <span className="min-w-0 flex-1">{activeError}</span>
            <button
              aria-label="Dismiss error"
              className="flex size-6 shrink-0 items-center justify-center rounded-full hover:bg-red-500/10 transition-colors"
              onClick={() => {
                setLocalError(null)
                onClearError?.()
              }}
              type="button"
            >
              <X aria-hidden="true" className="size-3.5" />
            </button>
          </div>
        ) : null}

        {/* ── Main Input Pill with Balanced Optical Alignment ───────────── */}
        <div
          className="relative flex items-center gap-2 rounded-full px-3 py-1.5 transition-all duration-200"
          style={{
            background: 'var(--bg-container-high)',
            border: '1px solid var(--border-default)',
            boxShadow: 'var(--shadow-card)',
          }}
        >
          <input
            accept="application/pdf,.pdf"
            className="sr-only"
            disabled={!canAttach}
            onChange={handleFileChange}
            ref={fileInputRef}
            type="file"
          />

          {/* Add PDF icon button with hover tooltip and float animation */}
          <div className="group relative flex items-center justify-center shrink-0">
            <button
              aria-label={uploadedPdf ? 'A PDF is already attached to this conversation' : 'Attach PDF'}
              className="flex size-8 sm:size-9 items-center justify-center rounded-full transition-all duration-200 hover:scale-110 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
              disabled={!canAttach}
              onClick={() => fileInputRef.current?.click()}
              style={{
                background: 'var(--bg-surface)',
                border: '1px solid var(--border-subtle)',
                color: 'var(--text-secondary)',
              }}
              onMouseEnter={(e) => {
                if (canAttach) {
                  const el = e.currentTarget as HTMLElement
                  el.style.color = 'var(--text-primary)'
                  el.style.borderColor = 'var(--border-default)'
                  el.style.boxShadow = '0 0 12px var(--accent-glow)'
                }
              }}
              onMouseLeave={(e) => {
                const el = e.currentTarget as HTMLElement
                el.style.color = 'var(--text-secondary)'
                el.style.borderColor = 'var(--border-subtle)'
                el.style.boxShadow = 'none'
              }}
              type="button"
            >
              <Plus aria-hidden="true" className="size-4 sm:size-4.5 stroke-[2.2] transition-transform duration-300 group-hover:rotate-90" />
            </button>

            {/* Floating tooltip message on hover */}
            <div
              className="pointer-events-none absolute bottom-full left-0 mb-3 hidden group-hover:flex items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1 text-[11px] font-medium z-50 transition-all duration-200"
              style={{
                background: 'var(--bg-surface)',
                border: '1px solid var(--border-default)',
                color: 'var(--text-primary)',
                boxShadow: '0 4px 20px rgba(0,0,0,0.5)',
              }}
            >
              <span>{uploadedPdf ? 'PDF attached' : 'Upload PDF · Document Q&A (Ethan)'}</span>
            </div>
          </div>

          {/* Clean Vertically Centered Textarea */}
          <textarea
            aria-label="Message AI Assistant"
            className="max-h-28 min-h-[24px] flex-1 resize-none overflow-y-auto border-0 bg-transparent px-1 py-1 text-sm md:text-[14.5px] leading-snug outline-none placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-0 focus-visible:outline-none focus-visible:ring-0 self-center"
            disabled={disabled}
            onChange={handleChange}
            onKeyDown={handleKeyDown}
            placeholder="Send Message · Type / to pick an agent"
            ref={textareaRef}
            rows={1}
            style={{
              color: 'var(--text-primary)',
              outline: 'none',
              boxShadow: 'none',
            }}
            value={value}
          />

          {/* Action Button (Stop or Send) */}
          {isStreaming ? (
            <button
              aria-label="Stop generating"
              className="flex size-8 sm:size-9 shrink-0 items-center justify-center rounded-full transition-all hover:scale-105 active:scale-95"
              onClick={onStop}
              style={{
                background: 'var(--accent-main)',
                color: 'var(--bg-base)',
              }}
              title="Stop generating"
              type="button"
            >
              <Square aria-hidden="true" className="size-3.5" fill="currentColor" />
            </button>
          ) : (
            <button
              aria-label="Send message"
              className={`flex size-8 sm:size-9 shrink-0 items-center justify-center rounded-full transition-all duration-200 ${
                canSend ? 'shadow-xs hover:scale-105 active:scale-95 cursor-pointer' : 'cursor-not-allowed opacity-60'
              }`}
              disabled={!canSend}
              onClick={submitMessage}
              style={{
                background: canSend ? 'var(--accent-main)' : 'var(--bg-surface)',
                border: '1px solid var(--border-subtle)',
                color: canSend ? 'var(--bg-base)' : 'var(--text-muted)',
              }}
              title="Send message"
              type="button"
            >
              <ArrowUp aria-hidden="true" className="size-4 sm:size-4.5 stroke-[2.5]" />
            </button>
          )}
        </div>
        <p className="mt-2 text-center text-[11px]" style={{ color: 'var(--text-muted)' }}>
          Enter to send · Shift + Enter for a new line
        </p>
      </div>
    </div>
  )
})
