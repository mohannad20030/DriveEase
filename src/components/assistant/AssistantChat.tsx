import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useLocation } from 'react-router-dom'
import { askAssistant, type ChatMessage } from '../../api/assistantApi'
import { errorMessage } from '../../api/client'
import AssistantMessage from './AssistantMessage'

const EXAMPLE_QUESTIONS = ['What is your cheapest car?', 'I need a car for 5 people', 'How do I rent a car?']

// The AI chat. It is hidden on the admin pages.
export default function AssistantChat() {
  const { pathname } = useLocation()
  const [isOpen, setIsOpen] = useState(false)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [question, setQuestion] = useState('')
  const [isThinking, setIsThinking] = useState(false)
  const [error, setError] = useState('')
  const endOfChat = useRef<HTMLDivElement>(null)

  useEffect(() => {
    endOfChat.current?.scrollIntoView?.({ block: 'nearest' })
  }, [messages, isThinking, error, isOpen])

  if (pathname.startsWith('/admin')) return null

  // Sends the question to the AI and shows the answer. If it fails, the question goes back in the box.
  const ask = async (text: string) => {
    const newQuestion = text.trim()
    if (!newQuestion || isThinking) return

    const newMessages: ChatMessage[] = [...messages, { role: 'user', content: newQuestion }]
    setMessages(newMessages)
    setQuestion('')
    setError('')
    setIsThinking(true)

    try {
      const answer = await askAssistant(newMessages)
      setMessages([...newMessages, { role: 'assistant', content: answer }])
    } catch (err) {
      setMessages(messages)
      setQuestion(newQuestion)
      setError(errorMessage(err))
    } finally {
      setIsThinking(false)
    }
  }

  // Sends the question that the customer typed.
  const submit = (event: FormEvent) => {
    event.preventDefault()
    ask(question)
  }

  if (!isOpen) {
    return (
      <button type="button" className="assistant-button" onClick={() => setIsOpen(true)}>
        Ask AI
      </button>
    )
  }

  return (
    <section className="assistant" aria-label="DriveEase Assistant">
      <header className="assistant-header">
        <h2>DriveEase Assistant</h2>
        <button type="button" className="icon-btn" aria-label="Close the assistant" onClick={() => setIsOpen(false)}>
          ×
        </button>
      </header>

      <div className="assistant-messages" aria-live="polite">
        <p className="assistant-message from-assistant">Hi! I can help you find a car or explain how renting works.</p>
        {messages.map((message, index) => (
          <AssistantMessage key={index} message={message} />
        ))}
        {messages.length === 0 && !isThinking && (
          <div className="assistant-examples">
            {EXAMPLE_QUESTIONS.map((example) => (
              <button key={example} type="button" onClick={() => ask(example)}>
                {example}
              </button>
            ))}
          </div>
        )}
        {isThinking && <p className="assistant-message from-assistant">Thinking…</p>}
        {error && (
          <p className="field-error" role="alert">
            {error}
          </p>
        )}
        <div ref={endOfChat} />
      </div>

      <form className="assistant-form" onSubmit={submit}>
        <input
          aria-label="Your question"
          placeholder="Ask about our cars…"
          value={question}
          maxLength={1000}
          dir="auto"
          onChange={(event) => setQuestion(event.target.value)}
        />
        <button type="submit" className="icon-btn" disabled={isThinking || !question.trim()}>
          Send
        </button>
      </form>
      <small className="assistant-note">AI can make mistakes. Don’t share personal information here.</small>
    </section>
  )
}
