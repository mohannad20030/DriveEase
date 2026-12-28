import Button from './Button'

interface ErrorMessageProps {
  message: string
  onRetry?: () => void
  title?: string
}

// Shows an error, with a button to try again.
export default function ErrorMessage({ message, onRetry, title = 'Something went wrong' }: ErrorMessageProps) {
  return (
    <div className="error-box" role="alert">
      <h3>{title}</h3>
      <p>{message}</p>
      {onRetry && (
        <Button variant="secondary" size="sm" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  )
}
