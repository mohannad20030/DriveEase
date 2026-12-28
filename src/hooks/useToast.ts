import { useContext } from 'react'
import { ToastContext, type ToastValue } from '../context/ToastContext'

// Gives a component the function that shows small messages.
export function useToast(): ToastValue {
  const value = useContext(ToastContext)
  if (!value) throw new Error('useToast must be used inside <ToastProvider>.')
  return value
}
