import { useState } from 'react'
import { AuthProvider, useAuth } from './contexts/AuthContext'
import { TokenProvider } from './contexts/TokenContext'
import { ThemeProvider } from './contexts/ThemeContext'
import { LoginPage } from './pages/LoginPage'
import { SignUpPage } from './pages/SignUpPage'
import { ChatPage } from './pages/ChatPage'
import { SplashScreen } from './components/SplashScreen/SplashScreen'

function AppContent() {
  const { isAuthenticated, isLoading } = useAuth()
  const [splashDone, setSplashDone] = useState(false)
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('login')

  return (
    <>
      {!splashDone && <SplashScreen onComplete={() => setSplashDone(true)} />}
      {splashDone && !isLoading && !isAuthenticated && (
        authMode === 'login' ? (
          <LoginPage onSwitchToSignUp={() => setAuthMode('signup')} />
        ) : (
          <SignUpPage onSwitchToLogin={() => setAuthMode('login')} />
        )
      )}
      {splashDone && !isLoading && isAuthenticated && (
        <div
          className="page-enter"
          style={{ minHeight: '100dvh', display: 'flex', flexDirection: 'column' }}
        >
          <ChatPage />
        </div>
      )}
    </>
  )
}

function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <TokenProvider>
          <AppContent />
        </TokenProvider>
      </AuthProvider>
    </ThemeProvider>
  )
}

export default App
