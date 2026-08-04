import {
  AlertCircle,
  FileCheck,
  FileText,
  FileUp,
  Loader2,
  Trash2,
  X,
} from 'lucide-react'
import {
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
} from 'react'
import type { RagUploadResponse } from '../../types/chat'

const MAX_FILE_SIZE = 50 * 1024 * 1024 // 50MB

interface PdfUploadCardProps {
  uploadedPdf?: RagUploadResponse | null
  isChatActive?: boolean
  isUploading?: boolean
  progress?: number
  error?: string | null
  onUpload: (file: File) => void
  onRemove: () => void
  onStartChat?: () => void
  onClearError?: () => void
}

export function PdfUploadCard({
  uploadedPdf,
  isChatActive = false,
  isUploading = false,
  progress = 0,
  error = null,
  onUpload,
  onRemove,
  onStartChat,
  onClearError,
}: PdfUploadCardProps) {
  const [isDragOver, setIsDragOver] = useState(false)
  const [localError, setLocalError] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const activeError = error || localError

  const validateAndUpload = (file: File) => {
    setLocalError(null)
    onClearError?.()

    if (!file.name.toLowerCase().endsWith('.pdf')) {
      setLocalError('Only PDF files are supported.')
      return
    }

    if (file.size > MAX_FILE_SIZE) {
      setLocalError('File exceeds the 50 MB size limit.')
      return
    }

    onUpload(file)
  }

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files
    if (files && files.length > 0) {
      validateAndUpload(files[0])
    }
    if (fileInputRef.current) {
      fileInputRef.current.value = ''
    }
  }

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    e.stopPropagation()
    if (!isDragOver) setIsDragOver(true)
  }

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    e.stopPropagation()
    setIsDragOver(false)
  }

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    e.stopPropagation()
    setIsDragOver(false)

    const files = e.dataTransfer.files
    if (files && files.length > 0) {
      validateAndUpload(files[0])
    }
  }

  return (
    <section
      className="flex flex-col items-center justify-center rounded-xl p-3.5 text-center transition-all duration-200"
      style={{
        background: 'var(--bg-container)',
        border: activeError
          ? '1px solid rgba(239, 68, 68, 0.4)'
          : uploadedPdf
            ? '1px solid var(--border-strong)'
            : isDragOver
              ? '1px dashed var(--accent-main)'
              : '1px solid var(--border-default)',
        boxShadow: isDragOver ? '0 0 16px var(--accent-glow)' : undefined,
      }}
    >
      {/* Hidden file input */}
      <input
        accept="application/pdf,.pdf"
        className="sr-only"
        disabled={isUploading}
        onChange={handleFileChange}
        ref={fileInputRef}
        type="file"
      />

      {/* Center-Aligned Card Header */}
      <div className="mb-2.5 flex w-full items-center justify-between gap-2 text-center">
        <div className="flex items-center gap-1.5 min-w-0 justify-center flex-1">
          <FileText className="size-3.5 shrink-0" style={{ color: 'var(--brand-icon)' }} />
          <h2
            className="truncate text-xs font-semibold uppercase tracking-[0.08em]"
            style={{ color: 'var(--text-primary)' }}
          >
            Ethan RAG Ingestion
          </h2>
        </div>
        <span
          className="shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-semibold"
          style={{
            background: uploadedPdf
              ? 'rgba(34, 197, 94, 0.12)'
              : 'var(--accent-bg)',
            color: uploadedPdf
              ? 'var(--color-success)'
              : 'var(--accent-bright)',
            border: uploadedPdf
              ? '1px solid rgba(34, 197, 94, 0.25)'
              : '1px solid var(--border-subtle)',
          }}
        >
          {uploadedPdf ? (isChatActive ? 'Ethan Active' : 'PDF Ready') : 'PDF Context'}
        </span>
      </div>

      {/* Uploading State */}
      {isUploading ? (
        <div className="w-full space-y-2 py-1 text-center">
          <div className="flex items-center justify-between text-xs">
            <span className="flex items-center gap-1.5" style={{ color: 'var(--text-secondary)' }}>
              <Loader2 className="size-3.5 animate-spin" style={{ color: 'var(--accent-main)' }} />
              Uploading & Indexing PDF...
            </span>
            <span style={{ color: 'var(--text-muted)' }}>{progress}%</span>
          </div>
          <div
            className="h-1.5 w-full overflow-hidden rounded-full"
            style={{ background: 'var(--bg-highest)' }}
          >
            <div
              className="h-full rounded-full transition-[width] duration-300 ease-out"
              style={{
                width: `${progress}%`,
                background:
                  'linear-gradient(90deg, var(--accent-dim), var(--accent-main), var(--accent-bright))',
                boxShadow: '0 0 8px var(--accent-glow)',
              }}
            />
          </div>
        </div>
      ) : uploadedPdf ? (
        /* Indexed PDF State (Center Aligned Layout) */
        <>
        <div
          className="group relative flex w-full items-center justify-between gap-2 rounded-lg p-2.5 transition-colors"
          style={{
            background: 'var(--bg-container-high)',
            border: '1px solid var(--border-subtle)',
          }}
        >
          <div className="flex items-center gap-2.5 min-w-0 text-left">
            <div
              className="flex size-8 shrink-0 items-center justify-center rounded-lg"
              style={{
                background: 'rgba(34, 197, 94, 0.1)',
                border: '1px solid rgba(34, 197, 94, 0.2)',
              }}
            >
              <FileCheck className="size-4" style={{ color: 'var(--color-success)' }} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <p
                  className="truncate text-xs font-medium"
                  title={uploadedPdf.file_name}
                  style={{ color: 'var(--text-primary)' }}
                >
                  {uploadedPdf.file_name}
                </p>
              </div>
              <p className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                Upload complete · {uploadedPdf.pages > 0 ? `${uploadedPdf.pages} pages` : 'Indexed'}
              </p>
            </div>
          </div>
          <button
            aria-label="Remove uploaded PDF"
            className="rounded-lg p-1.5 transition-colors shrink-0"
            onClick={onRemove}
            style={{ color: 'var(--text-secondary)' }}
            onMouseEnter={(e) => {
              const el = e.currentTarget as HTMLElement
              el.style.background = 'rgba(239, 68, 68, 0.15)'
              el.style.color = 'var(--color-danger)'
            }}
            onMouseLeave={(e) => {
              const el = e.currentTarget as HTMLElement
              el.style.background = ''
              el.style.color = 'var(--text-secondary)'
            }}
            title="Remove document context"
            type="button"
          >
            <Trash2 className="size-4" />
          </button>
        </div>
        {onStartChat ? (
          <button
            className="mt-2 w-full rounded-lg px-3 py-2 text-xs font-semibold transition-colors"
            onClick={onStartChat}
            style={{
              background: 'var(--accent-main)',
              color: 'var(--bg-base)',
            }}
            type="button"
          >
            Start Chat
          </button>
        ) : null}
        </>
      ) : (
        /* Center-Aligned Idle Dropzone State */
        <div
          className="flex w-full cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed p-3 text-center transition-all duration-200"
          style={{
            background: isDragOver ? 'var(--accent-bg-hover)' : 'var(--bg-container-low)',
            borderColor: isDragOver ? 'var(--accent-main)' : 'var(--border-default)',
          }}
          onClick={() => fileInputRef.current?.click()}
          onDragLeave={handleDragLeave}
          onDragOver={handleDragOver}
          onDrop={handleDrop}
        >
          <div
            className="mb-1.5 flex size-8 items-center justify-center rounded-lg transition-transform duration-200 group-hover:scale-105"
            style={{
              background: 'var(--accent-bg)',
              border: '1px solid var(--border-subtle)',
            }}
          >
            <FileUp className="size-4" style={{ color: 'var(--accent-bright)' }} />
          </div>
          <p className="text-xs font-medium" style={{ color: 'var(--text-primary)' }}>
            Upload PDF for Ethan
          </p>
          <p className="mt-0.5 text-[10px]" style={{ color: 'var(--text-muted)' }}>
            Drag & drop or click to upload (PDF max 50MB)
          </p>
        </div>
      )}

      {/* Error Feedback */}
      {activeError ? (
        <div
          className="mt-2 flex w-full items-center justify-between gap-1.5 rounded-lg px-2 py-1.5 text-xs text-left"
          style={{
            background: 'rgba(239, 68, 68, 0.1)',
            border: '1px solid rgba(239, 68, 68, 0.25)',
            color: 'var(--color-danger)',
          }}
        >
          <div className="flex items-center gap-1.5 min-w-0">
            <AlertCircle className="size-3.5 shrink-0" />
            <span className="truncate text-[11px]">{activeError}</span>
          </div>
          <button
            aria-label="Dismiss error"
            className="rounded p-0.5 transition-colors shrink-0"
            onClick={() => {
              setLocalError(null)
              onClearError?.()
            }}
            type="button"
          >
            <X className="size-3.5" />
          </button>
        </div>
      ) : null}
    </section>
  )
}
