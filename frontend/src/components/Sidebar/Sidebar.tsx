import { Plus, Settings, X } from 'lucide-react'
import { useMemo, useState, type Dispatch, type SetStateAction } from 'react'
import { AIBrainIcon } from '../icons/AIBrainIcon'
import { ChatHistory } from './ChatHistory'
import { PdfUploadCard } from './PdfUploadCard'
import type { ChatHistoryEntry } from './sidebar.types'
import { SidebarSearch } from './SidebarSearch'
import { UsageCard } from './UsageCard'
import type { RagUploadResponse } from '../../types/chat'

const pinnedChatsSessionKey = 'ai-assistant-pinned-chats'
const favoriteChatsSessionKey = 'ai-assistant-favorite-chats'

function getStoredChatIds(key: string) {
  try {
    return new Set<string>(JSON.parse(sessionStorage.getItem(key) ?? '[]'))
  } catch {
    return new Set<string>()
  }
}

interface SidebarProps {
  activeChatId: string | null
  chats: ChatHistoryEntry[]
  onClose?: () => void
  onChatDelete: (chatId: string) => void
  onChatRename: (chatId: string, title: string) => void
  onChatSelect: (chatId: string) => void
  onNewChat: () => void
  uploadedPdf?: RagUploadResponse | null
  isUploadingPdf?: boolean
  pdfUploadProgress?: number
  pdfUploadError?: string | null
  onUploadPdf?: (file: File) => void
  onRemovePdf?: () => void
  onClearPdfError?: () => void
}

export function Sidebar({
  activeChatId,
  chats,
  onClose,
  onChatDelete,
  onChatRename,
  onChatSelect,
  onNewChat,
  uploadedPdf,
  isUploadingPdf,
  pdfUploadProgress,
  pdfUploadError,
  onUploadPdf,
  onRemovePdf,
  onClearPdfError,
}: SidebarProps) {
  const [searchValue, setSearchValue] = useState('')
  const [renamingChatId, setRenamingChatId] = useState<string | null>(null)
  const [renameValue, setRenameValue] = useState('')
  const [pinnedChatIds, setPinnedChatIds] = useState(() =>
    getStoredChatIds(pinnedChatsSessionKey),
  )
  const [favoriteChatIds, setFavoriteChatIds] = useState(() =>
    getStoredChatIds(favoriteChatsSessionKey),
  )

  const visibleChats = useMemo(() => {
    const normalizedSearch = searchValue.trim().toLocaleLowerCase()

    const matchingChats = normalizedSearch
      ? chats.filter((chat) =>
          chat.title.toLocaleLowerCase().includes(normalizedSearch),
        )
      : chats

    return [...matchingChats].sort(
      (first, second) =>
        Number(pinnedChatIds.has(second.id)) -
        Number(pinnedChatIds.has(first.id)),
    )
  }, [chats, pinnedChatIds, searchValue])

  const toggleStoredChatId = (
    chatId: string,
    key: string,
    setIds: Dispatch<SetStateAction<Set<string>>>,
  ) => {
    setIds((current) => {
      const next = new Set(current)
      if (next.has(chatId)) next.delete(chatId)
      else next.add(chatId)
      sessionStorage.setItem(key, JSON.stringify([...next]))
      return next
    })
  }

  const handleNewChat = () => {
    setSearchValue('')
    setRenamingChatId(null)
    setRenameValue('')
    onNewChat()
    onClose?.()
  }

  const handleChatSelect = (chatId: string) => {
    onChatSelect(chatId)
    onClose?.()
  }

  const handleChatDelete = (chatId: string) => {
    onChatDelete(chatId)
    if (chatId === renamingChatId) {
      setRenamingChatId(null)
      setRenameValue('')
    }
  }

  const handleChatRenameStart = (chat: ChatHistoryEntry) => {
    setRenamingChatId(chat.id)
    setRenameValue(chat.title)
  }

  const handleChatRenameSave = () => {
    const nextTitle = renameValue.trim()
    if (renamingChatId && nextTitle) {
      onChatRename(renamingChatId, nextTitle)
    }
    setRenamingChatId(null)
    setRenameValue('')
  }

  return (
    <div
      className="flex h-full min-h-0 flex-col gap-3 p-4"
      style={{ background: 'var(--bg-surface)' }}
    >
      {/* Sidebar header */}
      <div className="flex items-center gap-3 px-1 py-1">
        <div
          className="flex size-10 shrink-0 items-center justify-center rounded-xl"
          style={{
            background: 'linear-gradient(145deg, #1a2740 0%, #0f1a2e 100%)',
            border: '1px solid var(--border-default)',
            boxShadow: '0 0 18px var(--accent-glow), inset 0 1px 0 rgba(255,255,255,0.05)',
          }}
        >
          <AIBrainIcon size={20} style={{ color: 'var(--brand-icon)' }} />
        </div>
        <div className="min-w-0 flex-1">
          <h1
            className="gradient-text-gold truncate font-heading text-xl font-bold leading-tight"
          >
            AI Assistant
          </h1>
          <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
            AI Specialist
          </p>
        </div>
        <button
          aria-label="Close navigation"
          className="rounded-lg p-2 transition-colors md:hidden"
          onClick={onClose}
          style={{ color: 'var(--text-secondary)' }}
          onMouseEnter={(e) => {
            (e.currentTarget as HTMLElement).style.background = 'var(--bg-container-high)'
            ;(e.currentTarget as HTMLElement).style.color = 'var(--accent-main)'
          }}
          onMouseLeave={(e) => {
            (e.currentTarget as HTMLElement).style.background = ''
            ;(e.currentTarget as HTMLElement).style.color = 'var(--text-secondary)'
          }}
          type="button"
        >
          <X aria-hidden="true" className="size-5" />
        </button>
      </div>

      {/* New Chat button */}
      <button
        className="group flex items-center justify-center gap-2 rounded-xl px-4 py-3 font-semibold text-white transition-all duration-200 active:scale-[0.98]"
        style={{
          background: 'linear-gradient(135deg, var(--accent-bright) 0%, var(--accent-main) 100%)',
          boxShadow: '0 4px 20px var(--accent-glow), inset 0 1px 0 rgba(255,255,255,0.12)',
          color: 'var(--bg-base)',
          fontWeight: 700,
        }}
        onMouseEnter={(e) => {
          (e.currentTarget as HTMLElement).style.boxShadow =
            '0 4px 28px var(--accent-glow), inset 0 1px 0 rgba(255,255,255,0.12)'
          ;(e.currentTarget as HTMLElement).style.transform = 'translateY(-1px)'
        }}
        onMouseLeave={(e) => {
          (e.currentTarget as HTMLElement).style.boxShadow =
            '0 4px 20px var(--accent-glow), inset 0 1px 0 rgba(255,255,255,0.12)'
          ;(e.currentTarget as HTMLElement).style.transform = ''
        }}
        onClick={handleNewChat}
        type="button"
      >
        <Plus aria-hidden="true" className="size-5" />
        New Chat
      </button>

      <SidebarSearch onChange={setSearchValue} value={searchValue} />

      {/* Chat history list */}
      <div className="min-h-0 flex-1 overflow-y-auto pr-1">
        <ChatHistory
          activeChatId={activeChatId}
          chats={visibleChats}
          favoriteChatIds={favoriteChatIds}
          onChatDelete={handleChatDelete}
          onChatRenameCancel={() => {
            setRenamingChatId(null)
            setRenameValue('')
          }}
          onChatRenameChange={setRenameValue}
          onChatRenameSave={handleChatRenameSave}
          onChatRenameStart={handleChatRenameStart}
          onChatSelect={handleChatSelect}
          onFavoriteToggle={(chatId) =>
            toggleStoredChatId(
              chatId,
              favoriteChatsSessionKey,
              setFavoriteChatIds,
            )
          }
          onPinToggle={(chatId) =>
            toggleStoredChatId(chatId, pinnedChatsSessionKey, setPinnedChatIds)
          }
          pinnedChatIds={pinnedChatIds}
          renameValue={renameValue}
          renamingChatId={renamingChatId}
        />
      </div>

      {/* Sidebar footer */}
      <div
        className="shrink-0 space-y-2 pt-3"
        style={{ borderTop: '1px solid var(--border-default)' }}
      >
        <button
          className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-all duration-200"
          style={{ color: 'var(--text-secondary)' }}
          onMouseEnter={(e) => {
            (e.currentTarget as HTMLElement).style.background = 'var(--bg-container-high)'
            ;(e.currentTarget as HTMLElement).style.color = 'var(--text-primary)'
          }}
          onMouseLeave={(e) => {
            (e.currentTarget as HTMLElement).style.background = ''
            ;(e.currentTarget as HTMLElement).style.color = 'var(--text-secondary)'
          }}
          type="button"
        >
          <Settings aria-hidden="true" className="size-5" />
          Settings
        </button>
        <UsageCard limit={1000} used={750} />
        <PdfUploadCard
          error={pdfUploadError}
          isUploading={isUploadingPdf}
          onClearError={onClearPdfError}
          onRemove={() => onRemovePdf?.()}
          onUpload={(file) => onUploadPdf?.(file)}
          progress={pdfUploadProgress}
          uploadedPdf={uploadedPdf}
        />
      </div>
    </div>
  )
}
