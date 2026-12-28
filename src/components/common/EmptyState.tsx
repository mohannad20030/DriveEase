import type { ReactNode } from 'react'

interface EmptyStateProps {
  title: string
  message?: string
  icon?: string
  action?: ReactNode
}

// What we show when a list is empty.
export default function EmptyState({ title, message, icon = '◆', action }: EmptyStateProps) {
  return (
    <div className="empty-state">
      <span className="empty-icon" aria-hidden="true">
        {icon}
      </span>
      <h3>{title}</h3>
      {message && <p>{message}</p>}
      {action}
    </div>
  )
}
