import { useState } from 'react'
import { ThemeProvider } from './contexts/ThemeContext'
import { ChatPage } from './pages/ChatPage'
import { SplashScreen } from './components/SplashScreen/SplashScreen'

function App() {
  const [splashDone, setSplashDone] = useState(false)

  return (
    <ThemeProvider>
      {!splashDone && <SplashScreen onComplete={() => setSplashDone(true)} />}
      {splashDone && (
        <div
          className="page-enter"
          style={{ minHeight: '100dvh', display: 'flex', flexDirection: 'column' }}
        >
          <ChatPage />
        </div>
      )}
    </ThemeProvider>
  )
}

export default App
