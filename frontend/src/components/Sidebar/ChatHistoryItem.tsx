import { Check, Pencil, Pin, Star, Trash2, X } from 'lucide-react'
import type { KeyboardEvent } from 'react'
import type { ChatHistoryEntry } from './sidebar.types'

interface ChatHistoryItemProps {
  chat: ChatHistoryEntry
  isActive: boolean
  isFavorite: boolean
  isPinned: boolean
  isRenaming: boolean
  renameValue: string
  onDelete: () => void
  onRenameCancel: () => void
  onRenameChange: (value: string) => void
  onRenameSave: () => void
  onRenameStart: () => void
  onSelect: () => void
  onFavoriteToggle: () => void
  onPinToggle: () => void
}

function formatChatDate(timestamp?: string) {
  if (!timestamp) return 'Today'

  const date = new Date(timestamp)
  if (Number.isNaN(date.getTime())) return 'Today'

  const today = new Date()
  const startOfToday = new Date(today.getFullYear(), today.getMonth(), today.getDate())
  const startOfDate = new Date(date.getFullYear(), date.getMonth(), date.getDate())
  const daysAgo = Math.round(
    (startOfToday.getTime() - startOfDate.getTime()) / 86_400_000,
  )

  if (daysAgo <= 0) return 'Today'
  if (daysAgo === 1) return 'Yesterday'
  return new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric' }).format(date)
}

export function ChatHistoryItem({
  chat,
  isActive,
  isFavorite,
  isPinned,
  isRenaming,
  renameValue,
  onDelete,
  onRenameCancel,
  onRenameChange,
  onRenameSave,
  onRenameStart,
  onSelect,
  onFavoriteToggle,
  onPinToggle,
}: ChatHistoryItemProps) {
  const handleRenameKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      onRenameSave()
    }

    if (event.key === 'Escape') {
      onRenameCancel()
    }
  }

  if (isRenaming) {
    return (
      <div className="flex items-center gap-1 rounded-xl bg-surface-container-high p-1.5">
        <input
          aria-label={`Rename ${chat.title}`}
          autoFocus
          className="min-w-0 flex-1 rounded-lg border border-primary-container bg-surface-container-lowest px-2 py-1.5 text-sm text-on-surface outline-none"
          maxLength={80}
          onChange={(event) => onRenameChange(event.target.value)}
          onKeyDown={handleRenameKeyDown}
          value={renameValue}
        />
        <button
          aria-label="Save chat name"
          className="rounded-lg p-1.5 text-primary transition-colors hover:bg-primary/10"
          onClick={onRenameSave}
          type="button"
        >
          <Check aria-hidden="true" className="size-4" />
        </button>
        <button
          aria-label="Cancel rename"
          className="rounded-lg p-1.5 text-on-surface-variant transition-colors hover:bg-surface-container-highest"
          onClick={onRenameCancel}
          type="button"
        >
          <X aria-hidden="true" className="size-4" />
        </button>
      </div>
    )
  }

  return (
    <div
      className={`group relative flex items-center rounded-xl transition-colors before:absolute before:bottom-2 before:left-0 before:top-2 before:w-0.5 before:rounded-full before:transition-colors ${
        isActive
          ? 'bg-surface-container-low text-on-surface before:bg-primary'
          : 'text-on-surface-variant hover:bg-surface-container-low'
      }`}
    >
      <button
        aria-current={isActive ? 'page' : undefined}
        className="min-w-0 flex-1 px-3 py-2 text-left"
        onClick={onSelect}
        title={chat.title}
        type="button"
      >
        <span className="block truncate text-sm">{chat.title}</span>
        <span className="mt-0.5 block text-[10px] text-on-surface-variant/60">
          {formatChatDate(chat.timestamp)}
        </span>
      </button>
      <div className="flex shrink-0 items-center pr-1 opacity-100 transition-opacity md:opacity-0 md:group-focus-within:opacity-100 md:group-hover:opacity-100">
        <button
          aria-label={isPinned ? `Unpin ${chat.title}` : `Pin ${chat.title}`}
          aria-pressed={isPinned}
          className={`rounded-md p-1 text-on-surface-variant transition-colors hover:bg-surface-container-highest hover:text-primary ${
            isPinned ? 'text-primary' : ''
          }`}
          onClick={onPinToggle}
          type="button"
        >
          <Pin aria-hidden="true" className="size-3" fill={isPinned ? 'currentColor' : 'none'} />
        </button>
        <button
          aria-label={
            isFavorite
              ? `Remove ${chat.title} from favorites`
              : `Add ${chat.title} to favorites`
          }
          aria-pressed={isFavorite}
          className={`rounded-md p-1 text-on-surface-variant transition-colors hover:bg-surface-container-highest hover:text-warning ${
            isFavorite ? 'text-warning' : ''
          }`}
          onClick={onFavoriteToggle}
          type="button"
        >
          <Star aria-hidden="true" className="size-3" fill={isFavorite ? 'currentColor' : 'none'} />
        </button>
        <button
          aria-label={`Rename ${chat.title}`}
          className="rounded-lg p-1.5 text-on-surface-variant transition-colors hover:bg-surface-container-highest hover:text-primary"
          onClick={onRenameStart}
          type="button"
        >
          <Pencil aria-hidden="true" className="size-3.5" />
        </button>
        <button
          aria-label={`Delete ${chat.title}`}
          className="rounded-lg p-1.5 text-on-surface-variant transition-colors hover:bg-red-400/10 hover:text-red-300"
          onClick={onDelete}
          type="button"
        >
          <Trash2 aria-hidden="true" className="size-3.5" />
        </button>
      </div>
    </div>
  )
}
