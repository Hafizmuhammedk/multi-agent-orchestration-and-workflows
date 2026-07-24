import { ArrowUp, Paperclip, X } from 'lucide-react'
import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent,
} from 'react'

const MAX_FILES = 5
const MAX_FILE_SIZE = 10 * 1024 * 1024

export interface ChatInputHandle {
  focus: () => void
}

export interface ChatInputProps {
  value: string
  disabled?: boolean
  resetKey?: string
  onChange: (value: string) => void
  onSend: (message: string, files: File[]) => void
}

export const ChatInput = forwardRef<ChatInputHandle, ChatInputProps>(
  function ChatInput(
    { value, disabled = false, resetKey, onChange, onSend },
    forwardedRef,
  ) {
    const textareaRef = useRef<HTMLTextAreaElement>(null)
    const fileInputRef = useRef<HTMLInputElement>(null)
    const [files, setFiles] = useState<File[]>([])
    const [fileError, setFileError] = useState<string | null>(null)

    useImperativeHandle(
      forwardedRef,
      () => ({
        focus: () => textareaRef.current?.focus(),
      }),
      [],
    )

    useEffect(() => {
      setFiles([])
      setFileError(null)
    }, [resetKey])

    useLayoutEffect(() => {
      const textarea = textareaRef.current

      if (!textarea) {
        return
      }

      textarea.style.height = 'auto'
      textarea.style.height = `${Math.min(textarea.scrollHeight, 160)}px`
    }, [value])

    const submitMessage = () => {
      const message = value.trim()

      if (disabled || (!message && files.length === 0)) {
        return
      }
      onSend(message, files)
      setFiles([])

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

      setFileError(
        oversizedFile
          ? `${oversizedFile.name} exceeds the 10 MB limit.`
          : incomingFiles.length > MAX_FILES
            ? `You can attach up to ${MAX_FILES} files at a time.`
            : null,
      )
      setFiles(selectedFiles)
    }

    return (
      <div className="w-full bg-background px-4 pb-4 pt-3 md:px-6 md:pb-5">
        <div className="mx-auto w-full max-w-[920px]">
          <div className="rounded-[20px] border border-outline-variant bg-surface-container-low p-2 shadow-sm transition-[border-color,box-shadow] focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/15">
            {files.length > 0 ? (
              <div className="flex flex-wrap gap-2 px-2 pb-2">
                {files.map((file) => (
                  <span
                    className="inline-flex max-w-full items-center gap-1.5 rounded-lg bg-surface-container-high px-2 py-1 text-xs text-on-surface-variant"
                    key={`${file.name}-${file.lastModified}`}
                  >
                    <span className="truncate">{file.name}</span>
                    <button
                      aria-label={`Remove ${file.name}`}
                      className="shrink-0 rounded text-on-surface-variant hover:text-primary"
                      onClick={() =>
                        setFiles((currentFiles) =>
                          currentFiles.filter((item) => item !== file),
                        )
                      }
                      type="button"
                    >
                      <X aria-hidden="true" className="size-3.5" />
                    </button>
                  </span>
                ))}
              </div>
            ) : null}

            <div className="flex items-end gap-2">
              <input
                accept="image/png,image/jpeg,image/gif,image/webp,application/pdf"
                className="sr-only"
                disabled={disabled}
                multiple
                onChange={handleFilesSelected}
                ref={fileInputRef}
                type="file"
              />
              <button
                aria-label="Attach images or PDFs"
                className="flex size-10 shrink-0 items-center justify-center rounded-xl text-on-surface-variant transition-colors hover:bg-surface-container-high hover:text-primary disabled:cursor-not-allowed disabled:opacity-40"
                disabled={disabled}
                onClick={() => fileInputRef.current?.click()}
                title="Attach up to 5 images or PDFs (10 MB each)"
                type="button"
              >
                <Paperclip aria-hidden="true" className="size-5" />
              </button>
              <textarea
                aria-label="Message AI Assistant"
                className="max-h-40 min-h-10 flex-1 resize-none overflow-y-auto border-0 bg-transparent px-1 py-2 text-sm leading-6 text-on-surface outline-none placeholder:text-on-surface-variant/50 sm:text-base"
                onChange={(event) => onChange(event.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Message AI Assistant..."
                ref={textareaRef}
                rows={1}
                value={value}
              />
              <button
                aria-label="Send message"
                className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary text-on-primary shadow-sm transition-colors enabled:hover:bg-primary/90 enabled:active:bg-primary/80 disabled:cursor-not-allowed disabled:opacity-40"
                disabled={disabled || (!value.trim() && files.length === 0)}
                onClick={submitMessage}
                type="button"
              >
                <ArrowUp aria-hidden="true" className="size-5" />
              </button>
            </div>
          </div>
          {fileError ? (
            <p className="mt-2 px-2 text-xs text-danger" role="alert">
              {fileError}
            </p>
          ) : null}
          <div className="mt-2 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[10px] text-on-surface-variant/60">
            <span>
              <kbd className="font-sans text-on-surface-variant">Enter</kbd> to send
            </span>
            <span aria-hidden="true">·</span>
            <span>
              <kbd className="font-sans text-on-surface-variant">Shift + Enter</kbd> for a new line
            </span>
            <span aria-hidden="true">·</span>
            <span>AI can make mistakes.</span>
          </div>
        </div>
      </div>
    )
  },
)
