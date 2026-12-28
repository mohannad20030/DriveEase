import { apiRequest } from './client'

export interface ChatMessage {
  role: 'user' | 'assistant'
  content: string
}

const MESSAGES_TO_REMEMBER = 11

// Sends the last 11 messages to the AI assistant and returns its answer.
export async function askAssistant(messages: ChatMessage[]): Promise<string> {
  const lastMessages = messages.slice(-MESSAGES_TO_REMEMBER).map(shorten)
  const response = await apiRequest<{ answer: string }>('/assistant', {
    method: 'POST',
    body: { messages: lastMessages },
  })
  return response.answer
}

// Cuts a message to 1000 characters, the limit of the backend.
function shorten(message: ChatMessage): ChatMessage {
  return { ...message, content: message.content.slice(0, 1000) }
}
