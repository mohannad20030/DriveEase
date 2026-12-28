import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import TypeConfirmDialog from './TypeConfirmDialog'

afterEach(cleanup)

it('runs the action only after typing "confirm"', () => {
  const onConfirm = vi.fn()
  render(<TypeConfirmDialog title="Mark as paid?" message="Check the money." loading={false} onConfirm={onConfirm} onCancel={vi.fn()} />)

  const button = screen.getByRole<HTMLButtonElement>('button', { name: 'Confirm' })
  const field = screen.getByLabelText(/Type "confirm"/)
  expect(button.disabled).toBe(true)

  fireEvent.change(field, { target: { value: 'yes' } })
  fireEvent.submit(field)
  expect(button.disabled).toBe(true)
  expect(onConfirm).not.toHaveBeenCalled()

  fireEvent.change(field, { target: { value: 'Confirm ' } })
  fireEvent.click(button)
  expect(onConfirm).toHaveBeenCalledTimes(1)
})
