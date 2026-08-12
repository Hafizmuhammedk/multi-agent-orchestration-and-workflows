import { useCallback, useEffect, useState } from 'react'

const TOKEN_STORAGE_KEY = 'ai_assistant_token_usage'
const DEFAULT_MAX_DAILY_TOKENS = 10000

interface StoredTokenState {
  tokensUsed: number
  lastResetDate: string
  maxTokens: number
}

function get12HourDateString(): string {
  const date = new Date()
  const period = Math.floor(date.getHours() / 12)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}-${period}`
}

function loadInitialTokenState(defaultMax: number): StoredTokenState {
  const currentKey = get12HourDateString()
  try {
    const raw = localStorage.getItem(TOKEN_STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<StoredTokenState>
      if (parsed.lastResetDate === currentKey) {
        return {
          tokensUsed: typeof parsed.tokensUsed === 'number' ? Math.max(0, parsed.tokensUsed) : 0,
          lastResetDate: currentKey,
          maxTokens: typeof parsed.maxTokens === 'number' ? parsed.maxTokens : defaultMax,
        }
      }
    }
  } catch {
    // If local storage parsing fails, default to a fresh state
  }

  return {
    tokensUsed: 0,
    lastResetDate: currentKey,
    maxTokens: defaultMax,
  }
}

export function useTokenTracker(maxDailyTokens = DEFAULT_MAX_DAILY_TOKENS) {
  const [tokenState, setTokenState] = useState<StoredTokenState>(() =>
    loadInitialTokenState(maxDailyTokens),
  )

  // Check for 12-hour rollover
  const checkDailyReset = useCallback(() => {
    const currentKey = get12HourDateString()
    setTokenState((current) => {
      if (current.lastResetDate !== currentKey) {
        const newState = {
          tokensUsed: 0,
          lastResetDate: currentKey,
          maxTokens: current.maxTokens || maxDailyTokens,
        }
        try {
          localStorage.setItem(TOKEN_STORAGE_KEY, JSON.stringify(newState))
        } catch {
          // Ignore storage errors
        }
        return newState
      }
      return current
    })
  }, [maxDailyTokens])

  // Periodically check if 12-hour window has passed
  useEffect(() => {
    const interval = setInterval(checkDailyReset, 10000)
    return () => clearInterval(interval)
  }, [checkDailyReset])

  const consumeTokens = useCallback((count: number) => {
    if (!count || count <= 0) return

    setTokenState((current) => {
      const currentKey = get12HourDateString()
      const isNewPeriod = current.lastResetDate !== currentKey
      const currentUsed = isNewPeriod ? 0 : current.tokensUsed
      const newUsed = Math.min(current.maxTokens, currentUsed + count)

      const updated = {
        tokensUsed: newUsed,
        lastResetDate: currentKey,
        maxTokens: current.maxTokens,
      }

      try {
        localStorage.setItem(TOKEN_STORAGE_KEY, JSON.stringify(updated))
      } catch {
        // Ignore storage write failures
      }

      return updated
    })
  }, [])

  const resetTokens = useCallback(() => {
    const currentKey = get12HourDateString()
    const resetState = {
      tokensUsed: 0,
      lastResetDate: currentKey,
      maxTokens: maxDailyTokens,
    }
    try {
      localStorage.setItem(TOKEN_STORAGE_KEY, JSON.stringify(resetState))
    } catch {
      // Ignore
    }
    setTokenState(resetState)
  }, [maxDailyTokens])

  const tokensRemaining = Math.max(0, tokenState.maxTokens - tokenState.tokensUsed)
  const percentageRemaining = Math.min(100, Math.max(0, Math.round((tokensRemaining / tokenState.maxTokens) * 100)))
  const isLimitReached = tokensRemaining <= 0

  return {
    tokensRemaining,
    tokensUsed: tokenState.tokensUsed,
    maxTokens: tokenState.maxTokens,
    percentageRemaining,
    isLimitReached,
    consumeTokens,
    resetTokens,
  }
}

