import type { ChatHistoryEntry } from './sidebar.types'
import { ChatHistoryItem } from './ChatHistoryItem'

interface ChatHistoryProps {
  chats: ChatHistoryEntry[]
  favoriteChatIds?: Set<string>
  pinnedChatIds?: Set<string>
  activeChatId: string | null
  renamingChatId: string | null
  renameValue: string
  onChatDelete: (chatId: string) => void
  onChatRenameCancel: () => void
  onChatRenameChange: (value: string) => void
  onChatRenameSave: () => void
  onChatRenameStart: (chat: ChatHistoryEntry) => void
  onChatSelect: (chatId: string) => void
  onFavoriteToggle: (chatId: string) => void
  onPinToggle: (chatId: string) => void
}

const historyGroups: ChatHistoryEntry['group'][] = [
  'Today',
  'Previous 7 days',
]

export function ChatHistory({
  chats,
  favoriteChatIds = new Set<string>(),
  pinnedChatIds = new Set<string>(),
  activeChatId,
  renamingChatId,
  renameValue,
  onChatDelete,
  onChatRenameCancel,
  onChatRenameChange,
  onChatRenameSave,
  onChatRenameStart,
  onChatSelect,
  onFavoriteToggle,
  onPinToggle,
}: ChatHistoryProps) {
  if (chats.length === 0) {
    return (
      <p className="px-3 py-8 text-center text-sm text-on-surface-variant/60">
        No chats found
      </p>
    )
  }

  return (
    <div className="space-y-4">
      {historyGroups.map((group) => {
        const groupChats = chats.filter((chat) => chat.group === group)

        if (groupChats.length === 0) {
          return null
        }

        return (
          <section aria-labelledby={`history-${group}`} key={group}>
            <h2
              className="mb-1 px-3 text-[11px] font-semibold uppercase tracking-[0.08em] text-on-surface-variant/50"
              id={`history-${group}`}
            >
              {group}
            </h2>
            <div className="space-y-0.5">
              {groupChats.map((chat) => (
                <ChatHistoryItem
                  chat={chat}
                  isActive={chat.id === activeChatId}
                  isFavorite={favoriteChatIds.has(chat.id)}
                  isPinned={pinnedChatIds.has(chat.id)}
                  isRenaming={chat.id === renamingChatId}
                  key={chat.id}
                  onDelete={() => onChatDelete(chat.id)}
                  onRenameCancel={onChatRenameCancel}
                  onRenameChange={onChatRenameChange}
                  onRenameSave={onChatRenameSave}
                  onRenameStart={() => onChatRenameStart(chat)}
                  onSelect={() => onChatSelect(chat.id)}
                  onFavoriteToggle={() => onFavoriteToggle(chat.id)}
                  onPinToggle={() => onPinToggle(chat.id)}
                  renameValue={renameValue}
                />
              ))}
            </div>
          </section>
        )
      })}
    </div>
  )
}
