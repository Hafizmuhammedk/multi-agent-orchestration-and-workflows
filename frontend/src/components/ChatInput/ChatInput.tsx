import {
  AlertCircle,
  ArrowUp,
  FileText,
  Image,
  Paperclip,
  RotateCcw,
  X,
} from 'lucide-react'
import {
  forwardRef,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent,
} from 'react'
import type { UploadedAttachment } from '../../types/chat'

const MAX_FILES = 5
const MAX_FILE_SIZE = 10 * 1024 * 1024
const ACCEPTED_FILE_TYPES = [
  'image/png',
  'image/jpeg',
  'image/gif',
  'image/webp',
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/plain',
].join(',')

type UploadStatus = 'uploading' | 'processing' | 'completed' | 'error'

interface UploadItem {
  id: string
  file: File
  status: UploadStatus
  progress: number
  error?: string
  attachment?: UploadedAttachment
}

export interface ChatInputHandle {
  focus: () => void
}

export interface ChatInputProps {
  value: string
  disabled?: boolean
  onChange: (value: string) => void
  onSend: (message: string, attachments: UploadedAttachment[]) => void
  onUploadComplete?: (attachment: UploadedAttachment) => void
  onUploadFile: (
    file: File,
    onProgress: (progress: number) => void,
  ) => Promise<UploadedAttachment>
}

function createUploadId(file: File) {
  return `${file.name}-${file.lastModified}-${Math.random().toString(36).slice(2, 8)}`
}

function statusText(upload: UploadItem) {
  if (upload.status === 'uploading') return `Uploading ${upload.progress}%`
  if (upload.status === 'processing') return 'Processing...'
  if (upload.status === 'completed') return 'Completed'
  return upload.error ?? 'Upload failed. Please retry.'
}

function isUploadPending(upload: UploadItem) {
  return upload.status === 'uploading' || upload.status === 'processing'
}

function FileIcon({ file }: { file: File }) {
  return file.type.startsWith('image/') ? (
    <Image aria-hidden="true" className="size-3.5 shrink-0" />
  ) : (
    <FileText aria-hidden="true" className="size-3.5 shrink-0" />
  )
}

export const ChatInput = forwardRef<ChatInputHandle, ChatInputProps>(
  function ChatInput(
    {
      value,
      disabled = false,
      onChange,
      onSend,
      onUploadComplete,
      onUploadFile,
    },
    forwardedRef,
  ) {
    const textareaRef = useRef<HTMLTextAreaElement>(null)
    const fileInputRef = useRef<HTMLInputElement>(null)
    const [uploads, setUploads] = useState<UploadItem[]>([])
    const [fileError, setFileError] = useState<string | null>(null)
    const completedAttachments = uploads
      .map((upload) => upload.attachment)
      .filter((attachment): attachment is UploadedAttachment => Boolean(attachment))
    const hasPendingUploads = uploads.some(isUploadPending)
    const canSend =
      !disabled &&
      !hasPendingUploads &&
      (Boolean(value.trim()) || completedAttachments.length > 0)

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

    const startUpload = (upload: UploadItem) => {
      setUploads((currentUploads) =>
        currentUploads.map((item) =>
          item.id === upload.id
            ? { ...item, error: undefined, progress: 0, status: 'uploading' }
            : item,
        ),
      )

      void onUploadFile(upload.file, (progress) => {
        setUploads((currentUploads) =>
          currentUploads.map((item) =>
            item.id === upload.id
              ? {
                  ...item,
                  progress,
                  status: progress >= 100 ? 'processing' : 'uploading',
                }
              : item,
          ),
        )
      })
        .then((attachment) => {
          setUploads((currentUploads) =>
            currentUploads.map((item) =>
              item.id === upload.id
                ? {
                    ...item,
                    attachment,
                    progress: 100,
                    status: 'completed',
                  }
                : item,
            ),
          )
          onUploadComplete?.(attachment)
        })
        .catch((error: unknown) => {
          const message =
            typeof error === 'object' && error !== null && 'message' in error
              ? String((error as { message: unknown }).message)
              : 'Upload failed. Please retry.'

          setUploads((currentUploads) =>
            currentUploads.map((item) =>
              item.id === upload.id
                ? { ...item, error: message, progress: 0, status: 'error' }
                : item,
            ),
          )
        })
    }

    const submitMessage = () => {
      const message = value.trim()
      if (!canSend) return
      onSend(message, completedAttachments)
      setUploads((currentUploads) =>
        currentUploads.filter((upload) => upload.status === 'error'),
      )
      if (fileInputRef.current) {
        fileInputRef.current.value = ''
      }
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

    const handleFilesSelected = (event: ChangeEvent<HTMLInputElement>) => {
      const incomingFiles = Array.from(event.target.files ?? [])
      const oversizedFile = incomingFiles.find((file) => file.size > MAX_FILE_SIZE)
      const selectedFiles = incomingFiles
        .filter((file) => file.size <= MAX_FILE_SIZE)
        .slice(0, MAX_FILES)
      const uploadItems = selectedFiles.map((file) => ({
        id: createUploadId(file),
        file,
        progress: 0,
        status: 'uploading' as const,
      }))

      setFileError(
        oversizedFile
          ? `${oversizedFile.name} exceeds the 10 MB limit.`
          : incomingFiles.length > MAX_FILES
            ? `You can attach up to ${MAX_FILES} files at a time.`
            : null,
      )
      setUploads(uploadItems)
      uploadItems.forEach(startUpload)

      if (fileInputRef.current) {
        fileInputRef.current.value = ''
      }
    }

    const removeUpload = (uploadId: string) => {
      setUploads((currentUploads) =>
        currentUploads.filter((upload) => upload.id !== uploadId),
      )
    }

    const retryUpload = (upload: UploadItem) => {
      startUpload(upload)
    }

    return (
      <div
        className="w-full px-4 pb-4 pt-3 md:px-6 md:pb-5"
        style={{ background: 'transparent' }}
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
              el.style.boxShadow = 'var(--shadow-card), 0 0 0 3px var(--gold-bg)'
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
            {/* File uploads */}
            {uploads.length > 0 ? (
              <div className="grid gap-2 px-2 pb-2 sm:grid-cols-2">
                {uploads.map((upload) => (
                  <div
                    className="min-w-0 rounded-lg px-2 py-1.5 text-xs"
                    key={upload.id}
                    style={{
                      background:
                        upload.status === 'error'
                          ? 'rgba(239,68,68,0.07)'
                          : 'var(--bg-container-high)',
                      border:
                        upload.status === 'error'
                          ? '1px solid rgba(239,68,68,0.25)'
                          : '1px solid var(--border-subtle)',
                    }}
                  >
                    <div
                      className="flex min-w-0 items-center gap-1.5"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      <FileIcon file={upload.file} />
                      <span className="truncate">{upload.file.name}</span>
                      {upload.status === 'error' ? (
                        <AlertCircle
                          aria-hidden="true"
                          className="size-3.5 shrink-0"
                          style={{ color: 'var(--color-danger)' }}
                        />
                      ) : null}
                    </div>
                    <div className="mt-1 flex items-center justify-between gap-2">
                      <span
                        className="truncate text-[10px]"
                        style={{
                          color:
                            upload.status === 'error'
                              ? 'var(--color-danger)'
                              : upload.status === 'completed'
                                ? 'var(--green-bright)'
                                : 'var(--text-muted)',
                        }}
                      >
                        {statusText(upload)}
                      </span>
                      <span className="flex shrink-0 items-center gap-1">
                        {upload.status === 'error' ? (
                          <button
                            aria-label={`Retry ${upload.file.name}`}
                            className="rounded"
                            onClick={() => retryUpload(upload)}
                            style={{ color: 'var(--text-secondary)' }}
                            onMouseEnter={(e) => {
                              (e.currentTarget as HTMLElement).style.color = 'var(--gold-main)'
                            }}
                            onMouseLeave={(e) => {
                              (e.currentTarget as HTMLElement).style.color = 'var(--text-secondary)'
                            }}
                            type="button"
                          >
                            <RotateCcw aria-hidden="true" className="size-3.5" />
                          </button>
                        ) : null}
                        <button
                          aria-label={`Remove ${upload.file.name}`}
                          className="rounded"
                          onClick={() => removeUpload(upload.id)}
                          style={{ color: 'var(--text-secondary)' }}
                          onMouseEnter={(e) => {
                            (e.currentTarget as HTMLElement).style.color = 'var(--gold-main)'
                          }}
                          onMouseLeave={(e) => {
                            (e.currentTarget as HTMLElement).style.color = 'var(--text-secondary)'
                          }}
                          type="button"
                        >
                          <X aria-hidden="true" className="size-3.5" />
                        </button>
                      </span>
                    </div>
                    {isUploadPending(upload) ? (
                      <div
                        className="mt-1 h-1 overflow-hidden rounded-full"
                        style={{ background: 'var(--bg-highest)' }}
                      >
                        <div
                          className="h-full rounded-full transition-[width] duration-300"
                          style={{
                            width: `${upload.progress}%`,
                            background:
                              'linear-gradient(90deg, var(--gold-dim), var(--gold-main))',
                          }}
                        />
                      </div>
                    ) : null}
                  </div>
                ))}
              </div>
            ) : null}

            {/* Input row */}
            <div className="flex items-end gap-2">
              <input
                accept={ACCEPTED_FILE_TYPES}
                className="sr-only"
                disabled={disabled}
                multiple
                onChange={handleFilesSelected}
                ref={fileInputRef}
                type="file"
              />
              {/* Attach button */}
              <button
                aria-label="Attach images, screenshots, PDFs, DOCX, or TXT files"
                className="flex size-10 shrink-0 items-center justify-center rounded-xl transition-all duration-200 disabled:cursor-not-allowed disabled:opacity-40"
                disabled={disabled}
                onClick={() => fileInputRef.current?.click()}
                title="Attach images, screenshots, PDFs, DOCX, or TXT files"
                type="button"
                style={{ color: 'var(--text-secondary)' }}
                onMouseEnter={(e) => {
                  if (!disabled) {
                    (e.currentTarget as HTMLElement).style.background = 'var(--gold-bg)'
                    ;(e.currentTarget as HTMLElement).style.color = 'var(--gold-main)'
                  }
                }}
                onMouseLeave={(e) => {
                  (e.currentTarget as HTMLElement).style.background = ''
                  ;(e.currentTarget as HTMLElement).style.color = 'var(--text-secondary)'
                }}
              >
                <Paperclip aria-hidden="true" className="size-5" />
              </button>

              {/* Textarea */}
              <textarea
                aria-label="Message AI Assistant"
                className="max-h-40 min-h-10 flex-1 resize-none overflow-y-auto border-0 bg-transparent px-1 py-2 text-sm leading-6 outline-none sm:text-base"
                style={{
                  color: 'var(--text-primary)',
                }}
                onChange={(event) => onChange(event.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Message AI Assistant..."
                ref={textareaRef}
                rows={1}
                value={value}
              />

              {/* Send button */}
              <button
                aria-label="Send message"
                className="flex size-10 shrink-0 items-center justify-center rounded-xl shadow-sm transition-all duration-200 disabled:cursor-not-allowed disabled:opacity-35"
                style={{
                  background: canSend
                    ? 'linear-gradient(135deg, #C9A84C 0%, #a8893e 100%)'
                    : 'var(--bg-container-high)',
                  boxShadow: canSend
                    ? '0 4px 16px rgba(201,168,76,0.4)'
                    : undefined,
                  color: canSend ? '#0b1120' : 'var(--text-muted)',
                }}
                disabled={!canSend}
                onClick={submitMessage}
                title={hasPendingUploads ? 'Wait for uploads to finish' : 'Send message'}
                type="button"
                onMouseEnter={(e) => {
                  if (canSend) {
                    (e.currentTarget as HTMLElement).style.boxShadow =
                      '0 4px 24px rgba(201,168,76,0.55)'
                    ;(e.currentTarget as HTMLElement).style.transform = 'translateY(-1px)'
                  }
                }}
                onMouseLeave={(e) => {
                  if (canSend) {
                    (e.currentTarget as HTMLElement).style.boxShadow =
                      '0 4px 16px rgba(201,168,76,0.4)'
                    ;(e.currentTarget as HTMLElement).style.transform = ''
                  }
                }}
              >
                <ArrowUp aria-hidden="true" className="size-5" />
              </button>
            </div>
          </div>

          {/* File error */}
          {fileError ? (
            <p
              className="mt-2 px-2 text-xs"
              role="alert"
              style={{ color: 'var(--color-danger)' }}
            >
              {fileError}
            </p>
          ) : null}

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
