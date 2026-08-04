import { Check, MoreHorizontal, Pencil, Pin, Star, Trash2, X } from 'lucide-react'
import { useState, type FocusEvent, type KeyboardEvent } from 'react'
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
  const [isMenuOpen, setIsMenuOpen] = useState(false)
  const handleRenameKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') onRenameSave()
    if (event.key === 'Escape') onRenameCancel()
  }

  const handleMenuBlur = (event: FocusEvent<HTMLDivElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget)) setIsMenuOpen(false)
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
      className="group relative flex min-h-11 items-center rounded-lg transition-all duration-200"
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
        <span className="sr-only">{formatChatDate(chat.timestamp)}</span>
      </button>

      <div className="relative shrink-0 pr-1" onBlur={handleMenuBlur}>
        <button
          aria-expanded={isMenuOpen}
          aria-haspopup="menu"
          aria-label={`Conversation actions for ${chat.title}`}
          className="flex size-10 items-center justify-center rounded-lg opacity-100 sm:opacity-0 sm:group-focus-within:opacity-100 sm:group-hover:opacity-100"
          onClick={() => setIsMenuOpen((current) => !current)}
          style={{ color: 'var(--text-muted)' }}
          type="button"
        >
          <MoreHorizontal aria-hidden="true" className="size-4" />
        </button>
        {isMenuOpen ? (
          <div className="absolute right-1 top-10 z-20 min-w-40 rounded-lg p-1 shadow-xl" role="menu" style={{ background: 'var(--bg-container-high)', color: 'var(--text-secondary)' }}>
            <button className="flex min-h-10 w-full items-center gap-2 rounded-md px-3 text-left text-sm" onClick={() => { onPinToggle(); setIsMenuOpen(false) }} role="menuitem" type="button"><Pin aria-hidden="true" className="size-4" />{isPinned ? 'Unpin' : 'Pin'}</button>
            <button className="flex min-h-10 w-full items-center gap-2 rounded-md px-3 text-left text-sm" onClick={() => { onFavoriteToggle(); setIsMenuOpen(false) }} role="menuitem" type="button"><Star aria-hidden="true" className="size-4" />{isFavorite ? 'Unfavorite' : 'Favorite'}</button>
            <button className="flex min-h-10 w-full items-center gap-2 rounded-md px-3 text-left text-sm" onClick={() => { onRenameStart(); setIsMenuOpen(false) }} role="menuitem" type="button"><Pencil aria-hidden="true" className="size-4" />Rename</button>
            <button className="flex min-h-10 w-full items-center gap-2 rounded-md px-3 text-left text-sm" onClick={() => { onDelete(); setIsMenuOpen(false) }} role="menuitem" style={{ color: 'var(--color-danger)' }} type="button"><Trash2 aria-hidden="true" className="size-4" />Delete</button>
          </div>
        ) : null}
      </div>
    </div>
  )
}
