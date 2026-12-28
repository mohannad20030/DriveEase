import './App.css'
import AssistantChat from './components/assistant/AssistantChat'
import CarCelebration from './components/bookings/CarCelebration'
import Intro from './components/intro/Intro'
import AppRoutes from './routes/AppRoutes'

// The whole website: the intro, the pages, the AI chat and the celebration.
function App() {
  return (
    <>
      <Intro />
      <AppRoutes />
      <AssistantChat />
      <CarCelebration />
    </>
  )
}

export default App
