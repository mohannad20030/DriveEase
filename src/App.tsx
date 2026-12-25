import './App.css'
import AssistantChat from './components/assistant/AssistantChat'
import Intro from './components/intro/Intro'
import AppRoutes from './routes/AppRoutes'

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
