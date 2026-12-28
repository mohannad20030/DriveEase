const OPENROUTER_URL = 'https://openrouter.ai/api/v1/chat/completions'
const FREE_MODEL = 'openrouter/free'
const THIRTY_SECONDS = 30_000
const LONGEST_ANSWER_IN_TOKENS = 2000
const CREATIVITY = 0.2

export interface AiMessage {
  role: 'system' | 'user' | 'assistant'
  content: string
}

interface OpenRouterAnswer {
  choices?: { message?: { content?: string | null } }[]
}

export class AssistantUnavailableError extends Error {}

// Sends the messages to OpenRouter and returns the answer of the AI. Waits 30 seconds at most.
export async function askOpenRouter(messages: AiMessage[]): Promise<string> {
  const apiKey = process.env.OPENROUTER_API_KEY
  if (!apiKey) {
    throw new AssistantUnavailableError('OPENROUTER_API_KEY is missing in backend/.env.')
  }

  const response = await fetch(OPENROUTER_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: process.env.OPENROUTER_MODEL || FREE_MODEL,
      messages,
      max_tokens: LONGEST_ANSWER_IN_TOKENS,
      temperature: CREATIVITY,
    }),
    signal: AbortSignal.timeout(THIRTY_SECONDS),
  }).catch(() => {
    throw new AssistantUnavailableError('OpenRouter did not answer.')
  })

  if (!response.ok) {
    throw new AssistantUnavailableError(`OpenRouter answered with status ${response.status}.`)
  }

  const answer = (await response.json().catch(() => null)) as OpenRouterAnswer | null
  const text = answer?.choices?.[0]?.message?.content?.trim()
  if (!text) {
    throw new AssistantUnavailableError('OpenRouter sent an empty answer.')
  }
  return text
}
