import { useEffect, useState, type ReactNode } from 'react'
import { ThemeContext } from './theme-context'

type Theme = 'dark' | 'light'

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<Theme>(() => {
    try {
      const stored = localStorage.getItem('ai-assistant-theme') as Theme | null
      return stored === 'light' ? 'light' : 'dark'
    } catch {
      return 'dark'
    }
  })

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
    if (theme === 'dark') {
      document.documentElement.classList.add('dark')
    } else {
      document.documentElement.classList.remove('dark')
    }
    try {
      localStorage.setItem('ai-assistant-theme', theme)
    } catch {
      /* ignore */
    }
  }, [theme])

  const toggleTheme = (event?: any) => {
    const doc = document as any
    if (!doc.startViewTransition) {
      setTheme((t) => (t === 'dark' ? 'light' : 'dark'))
      return
    }

    const btn = typeof document !== 'undefined' ? document.getElementById('theme-toggle-btn') : null
    let x = window.innerWidth - 32
    let y = 32

    if (btn && typeof btn.getBoundingClientRect === 'function') {
      const rect = btn.getBoundingClientRect()
      x = rect.left + rect.width / 2
      y = rect.top + rect.height / 2
    } else if (event?.currentTarget && typeof event.currentTarget.getBoundingClientRect === 'function') {
      const rect = event.currentTarget.getBoundingClientRect()
      x = rect.left + rect.width / 2
      y = rect.top + rect.height / 2
    } else if (event?.clientX && event?.clientY) {
      x = event.clientX
      y = event.clientY
    } else if (event?.target && typeof event.target.getBoundingClientRect === 'function') {
      const rect = event.target.getBoundingClientRect()
      x = rect.left + rect.width / 2
      y = rect.top + rect.height / 2
    }

    const endRadius = Math.hypot(
      Math.max(x, window.innerWidth - x),
      Math.max(y, window.innerHeight - y)
    )

    document.documentElement.style.setProperty('--vt-x', `${Math.round(x)}px`)
    document.documentElement.style.setProperty('--vt-y', `${Math.round(y)}px`)
    document.documentElement.style.setProperty('--vt-r', `${Math.round(endRadius)}px`)

    try {
      const transition = doc.startViewTransition(() => {
        setTheme((t) => (t === 'dark' ? 'light' : 'dark'))
      })

      if (transition?.ready) {
        transition.ready.then(() => {
          document.documentElement.animate(
            {
              clipPath: [
                `circle(0px at ${x}px ${y}px)`,
                `circle(${endRadius}px at ${x}px ${y}px)`,
              ],
            },
            {
              duration: 500,
              easing: 'cubic-bezier(0.4, 0, 0.2, 1)',
              pseudoElement: '::view-transition-new(root)',
            }
          )
        }).catch(() => {})
      }
    } catch {
      setTheme((t) => (t === 'dark' ? 'light' : 'dark'))
    }
  }

  return (
    <ThemeContext.Provider value={{ theme, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  )
}
