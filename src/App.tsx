import './App.css'
import AssistantChat from './components/assistant/AssistantChat'
import Intro from './components/intro/Intro'
import AppRoutes from './routes/AppRoutes'

// The whole website: the intro, the pages and the AI chat.
function App() {
  return (
    <>
      <Intro />
      <AppRoutes />
      <AssistantChat />
    </>
  )
}

export default App
