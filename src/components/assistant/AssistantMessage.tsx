import { Link } from 'react-router-dom'
import type { ChatMessage } from '../../api/assistantApi'

const CAR_LINK = /(\[[^\]]+\]\(\/cars\/\d+\))/
const PARTS_OF_CAR_LINK = /^\[([^\]]+)\]\((\/cars\/\d+)\)$/

// Changes the car links in the answer into real links.
function showTextWithLinks(text: string) {
  const withoutBold = text.replaceAll('**', '')

  return withoutBold.split(CAR_LINK).map((part, index) => {
    const link = part.match(PARTS_OF_CAR_LINK)
    if (!link) return part

    const [, carName, carPage] = link
    return (
      <Link key={index} to={carPage}>
        {carName}
      </Link>
    )
  })
}

// Shows one message of the chat.
export default function AssistantMessage({ message }: { message: ChatMessage }) {
  return (
    <p className={`assistant-message from-${message.role}`} dir="auto">
      {message.role === 'assistant' ? showTextWithLinks(message.content) : message.content}
    </p>
  )
}
