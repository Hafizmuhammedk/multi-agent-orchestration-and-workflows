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
    if (event.key === 'Enter') onRenameSave()
    if (event.key === 'Escape') onRenameCancel()
  }

  if (isRenaming) {
    return (
      <div
        className="flex items-center gap-1 rounded-xl p-1.5"
        style={{ background: 'var(--bg-container)' }}
      >
        <input
          aria-label={`Rename ${chat.title}`}
          autoFocus
          className="min-w-0 flex-1 rounded-lg px-2 py-1.5 text-sm outline-none"
          style={{
            background: 'var(--bg-surface)',
            border: '1px solid var(--border-default)',
            color: 'var(--text-primary)',
          }}
          maxLength={80}
          onChange={(event) => onRenameChange(event.target.value)}
          onKeyDown={handleRenameKeyDown}
          value={renameValue}
        />
        <button
          aria-label="Save chat name"
          className="rounded-lg p-1.5 transition-colors"
          onClick={onRenameSave}
          style={{ color: 'var(--accent-main)' }}
          onMouseEnter={(e) => {
            (e.currentTarget as HTMLElement).style.background = 'var(--accent-bg)'
          }}
          onMouseLeave={(e) => {
            (e.currentTarget as HTMLElement).style.background = ''
          }}
          type="button"
        >
          <Check aria-hidden="true" className="size-4" />
        </button>
        <button
          aria-label="Cancel rename"
          className="rounded-lg p-1.5 transition-colors"
          onClick={onRenameCancel}
          style={{ color: 'var(--text-secondary)' }}
          onMouseEnter={(e) => {
            (e.currentTarget as HTMLElement).style.background = 'var(--bg-container-high)'
          }}
          onMouseLeave={(e) => {
            (e.currentTarget as HTMLElement).style.background = ''
          }}
          type="button"
        >
          <X aria-hidden="true" className="size-4" />
        </button>
      </div>
    )
  }

  return (
    <div
      className="group relative flex items-center rounded-xl transition-all duration-200"
      style={{
        background: isActive ? 'var(--accent-bg)' : undefined,
        borderLeft: isActive
          ? '2px solid var(--accent-main)'
          : '2px solid transparent',
        color: isActive ? 'var(--text-primary)' : 'var(--text-secondary)',
      }}
    >
      <button
        aria-current={isActive ? 'page' : undefined}
        className="min-w-0 flex-1 px-3 py-2 text-left transition-colors"
        onClick={onSelect}
        title={chat.title}
        type="button"
        onMouseEnter={(e) => {
          if (!isActive) {
            const parent = e.currentTarget.parentElement as HTMLElement
            parent.style.background = 'var(--bg-container)'
            parent.style.color = 'var(--text-primary)'
          }
        }}
        onMouseLeave={(e) => {
          if (!isActive) {
            const parent = e.currentTarget.parentElement as HTMLElement
            parent.style.background = ''
            parent.style.color = 'var(--text-secondary)'
          }
        }}
      >
        <span className="block truncate text-sm">{chat.title}</span>
        <span
          className="mt-0.5 block text-[10px]"
          style={{ color: 'var(--text-muted)', opacity: 0.7 }}
        >
          {formatChatDate(chat.timestamp)}
        </span>
      </button>

      {/* Action buttons */}
      <div className="flex shrink-0 items-center pr-1 opacity-100 transition-opacity duration-150 md:opacity-0 md:group-focus-within:opacity-100 md:group-hover:opacity-100">
        <button
          aria-label={isPinned ? `Unpin ${chat.title}` : `Pin ${chat.title}`}
          aria-pressed={isPinned}
          className="rounded-md p-1 transition-colors"
          onClick={onPinToggle}
          style={{ color: isPinned ? 'var(--accent-main)' : 'var(--text-muted)' }}
          onMouseEnter={(e) => {
            (e.currentTarget as HTMLElement).style.color = 'var(--accent-main)'
          }}
          onMouseLeave={(e) => {
            (e.currentTarget as HTMLElement).style.color = isPinned
              ? 'var(--accent-main)'
              : 'var(--text-muted)'
          }}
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
          className="rounded-md p-1 transition-colors"
          onClick={onFavoriteToggle}
          style={{ color: isFavorite ? 'var(--accent-main)' : 'var(--text-muted)' }}
          onMouseEnter={(e) => {
            (e.currentTarget as HTMLElement).style.color = 'var(--accent-main)'
          }}
          onMouseLeave={(e) => {
            (e.currentTarget as HTMLElement).style.color = isFavorite
              ? 'var(--accent-main)'
              : 'var(--text-muted)'
          }}
          type="button"
        >
          <Star aria-hidden="true" className="size-3" fill={isFavorite ? 'currentColor' : 'none'} />
        </button>
        <button
          aria-label={`Rename ${chat.title}`}
          className="rounded-lg p-1.5 transition-colors"
          onClick={onRenameStart}
          style={{ color: 'var(--text-muted)' }}
          onMouseEnter={(e) => {
            (e.currentTarget as HTMLElement).style.color = 'var(--accent-main)'
          }}
          onMouseLeave={(e) => {
            (e.currentTarget as HTMLElement).style.color = 'var(--text-muted)'
          }}
          type="button"
        >
          <Pencil aria-hidden="true" className="size-3.5" />
        </button>
        <button
          aria-label={`Delete ${chat.title}`}
          className="rounded-lg p-1.5 transition-colors"
          onClick={onDelete}
          style={{ color: 'var(--text-muted)' }}
          onMouseEnter={(e) => {
            (e.currentTarget as HTMLElement).style.background = 'rgba(239,68,68,0.08)'
            ;(e.currentTarget as HTMLElement).style.color = '#ef4444'
          }}
          onMouseLeave={(e) => {
            (e.currentTarget as HTMLElement).style.background = ''
            ;(e.currentTarget as HTMLElement).style.color = 'var(--text-muted)'
          }}
          type="button"
        >
          <Trash2 aria-hidden="true" className="size-3.5" />
        </button>
      </div>
    </div>
  )
}
