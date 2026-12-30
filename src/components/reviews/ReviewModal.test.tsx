import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { ApiError } from '../../api/client'
import { createReview } from '../../api/reviewApi'
import type { BookingItem } from '../../types/booking'
import ReviewModal from './ReviewModal'

vi.mock('../../api/reviewApi')

const item = { id: 7, carName: 'Kia Rio' } as BookingItem
const onSaved = vi.fn()

afterEach(cleanup)

beforeEach(() => {
  vi.resetAllMocks()
  render(<ReviewModal item={item} onClose={vi.fn()} onSaved={onSaved} />)
})

it('sends the stars and the comment', async () => {
  vi.mocked(createReview).mockResolvedValue({ id: 1 })

  await userEvent.click(screen.getByRole('radio', { name: '4 out of 5: Good' }))
  await userEvent.type(screen.getByLabelText('Your comment'), 'Very clean')
  await userEvent.click(screen.getByRole('button', { name: 'Send review' }))

  expect(createReview).toHaveBeenCalledWith({ bookingItemId: 7, rating: 4, comment: 'Very clean' })
  expect(onSaved).toHaveBeenCalled()
})

it('asks for the stars first', async () => {
  await userEvent.click(screen.getByRole('button', { name: 'Send review' }))
  expect(screen.getByText('Choose from 1 to 5 stars.')).toBeTruthy()
  expect(createReview).not.toHaveBeenCalled()
})

it('shows the error of the server', async () => {
  vi.mocked(createReview).mockRejectedValue(new ApiError(409, 'You already reviewed this rental.'))
  await userEvent.click(screen.getByRole('radio', { name: '1 out of 5: Very bad' }))
  await userEvent.click(screen.getByRole('button', { name: 'Send review' }))
  expect(await screen.findByText('You already reviewed this rental.')).toBeTruthy()
  expect(onSaved).not.toHaveBeenCalled()
})
