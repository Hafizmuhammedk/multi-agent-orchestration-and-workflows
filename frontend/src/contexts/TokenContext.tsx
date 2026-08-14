import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'

const MAX_TOKENS = 5000
const TOKEN_STORAGE_KEY = 'ai-assistant-token-usage'
const TOKEN_DATE_KEY = 'ai-assistant-token-date'

interface TokenState {
  tokensUsed: number
  tokensRemaining: number
  maxTokens: number
  isDepleting: boolean
  resetCountdown: string
}

interface TokenContextValue extends TokenState {
  consumeTokensForMessage: (messageText: string) => void
  consumeTokensForResponse: (responseText: string) => void
  resetTokens: () => void
}

const TokenContext = createContext<TokenContextValue | null>(null)

/** Returns a string key representing the current 4-hour block. */
function get4HourKey(date = new Date()): string {
  const period = Math.floor(date.getHours() / 4)
  return `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}-${period}`
}

/** Returns the Date of the next 4-hour boundary (04:00, 08:00, 12:00, 16:00, 20:00, 00:00+1). */
function getNext4HourResetTime(now = new Date()): Date {
  const next = new Date(now)
  const currentHour = now.getHours()
  // Next multiple-of-4 hour
  const nextHour = (Math.floor(currentHour / 4) + 1) * 4
  if (nextHour >= 24) {
    next.setDate(next.getDate() + 1)
    next.setHours(0, 0, 0, 0)
  } else {
    next.setHours(nextHour, 0, 0, 0)
  }
  return next
}

function formatCountdown(ms: number): string {
  if (ms <= 0) return '00h 00m 00s'
  const totalSec = Math.floor(ms / 1000)
  const hours = Math.floor(totalSec / 3600)
  const minutes = Math.floor((totalSec % 3600) / 60)
  const seconds = totalSec % 60
  return `${String(hours).padStart(2, '0')}h ${String(minutes).padStart(2, '0')}m ${String(seconds).padStart(2, '0')}s`
}

function loadStoredUsage(): number {
  try {
    const storedDate = localStorage.getItem(TOKEN_DATE_KEY)
    const currentKey = get4HourKey()
    if (storedDate !== currentKey) {
      // New 4-hour block — reset
      localStorage.setItem(TOKEN_DATE_KEY, currentKey)
      localStorage.setItem(TOKEN_STORAGE_KEY, '0')
      return 0
    }
    const raw = localStorage.getItem(TOKEN_STORAGE_KEY)
    return raw ? Math.min(MAX_TOKENS, parseInt(raw, 10)) : 0
  } catch {
    return 0
  }
}

function estimateTokensFromText(text: string): number {
  // Rough estimate: 1 token per ~4 characters (GPT-style tokenization)
  return Math.max(1, Math.ceil(text.length / 4))
}

export function TokenProvider({ children }: { children: ReactNode }) {
  const [tokensUsed, setTokensUsed] = useState<number>(loadStoredUsage)
  const [isDepleting, setIsDepleting] = useState(false)
  const [resetCountdown, setResetCountdown] = useState<string>(() => {
    const next = getNext4HourResetTime()
    return formatCountdown(next.getTime() - Date.now())
  })
  const depletingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Persist to localStorage whenever tokensUsed changes
  useEffect(() => {
    localStorage.setItem(TOKEN_STORAGE_KEY, String(tokensUsed))
    localStorage.setItem(TOKEN_DATE_KEY, get4HourKey())
  }, [tokensUsed])

  // Real-time tick every second to update countdown & check for 4-hour reset rollover
  useEffect(() => {
    const updateCountdown = () => {
      const now = new Date()
      const currentKey = get4HourKey(now)
      const storedKey = localStorage.getItem(TOKEN_DATE_KEY)

      if (storedKey && storedKey !== currentKey) {
        // 4-hour block rollover has occurred!
        setTokensUsed(0)
        localStorage.setItem(TOKEN_DATE_KEY, currentKey)
        localStorage.setItem(TOKEN_STORAGE_KEY, '0')
      }

      const nextReset = getNext4HourResetTime(now)
      const diff = nextReset.getTime() - now.getTime()
      setResetCountdown(formatCountdown(diff))
    }

    updateCountdown()
    const timer = setInterval(updateCountdown, 1000)
    return () => clearInterval(timer)
  }, [])

  const markDepleting = useCallback(() => {
    setIsDepleting(true)
    if (depletingTimerRef.current) clearTimeout(depletingTimerRef.current)
    depletingTimerRef.current = setTimeout(() => setIsDepleting(false), 2000)
  }, [])

  const consumeTokens = useCallback((amount: number) => {
    setTokensUsed((current) => {
      const next = Math.min(MAX_TOKENS, current + amount)
      if (next > current) markDepleting()
      return next
    })
  }, [markDepleting])

  const consumeTokensForMessage = useCallback((messageText: string) => {
    consumeTokens(estimateTokensFromText(messageText))
  }, [consumeTokens])

  const consumeTokensForResponse = useCallback((responseText: string) => {
    consumeTokens(estimateTokensFromText(responseText))
  }, [consumeTokens])

  const resetTokens = useCallback(() => {
    setTokensUsed(0)
    setIsDepleting(false)
    localStorage.setItem(TOKEN_STORAGE_KEY, '0')
    localStorage.setItem(TOKEN_DATE_KEY, get4HourKey())
  }, [])

  const tokensRemaining = Math.max(0, MAX_TOKENS - tokensUsed)

  return (
    <TokenContext.Provider
      value={{
        tokensUsed,
        tokensRemaining,
        maxTokens: MAX_TOKENS,
        isDepleting,
        resetCountdown,
        consumeTokensForMessage,
        consumeTokensForResponse,
        resetTokens,
      }}
    >
      {children}
    </TokenContext.Provider>
  )
}

export function useTokens() {
  const ctx = useContext(TokenContext)
  if (!ctx) throw new Error('useTokens must be used inside TokenProvider')
  return ctx
}
