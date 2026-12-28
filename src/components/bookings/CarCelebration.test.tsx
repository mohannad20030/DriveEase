import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { getNotifications, markAsRead } from '../../api/notificationApi'
import { AuthContext } from '../../context/AuthContext'
import { fakeAuth } from '../../test/renderWithAuth'
import type { User } from '../../types/user'
import CarCelebration from './CarCelebration'

vi.mock('../../api/notificationApi', () => ({ getNotifications: vi.fn(), markAsRead: vi.fn() }))

const HANDOVER = {
  id: 7,
  userId: 2,
  title: 'Enjoy your car!',
  message: 'Congratulations! You received the BMW M4. Drive safely!',
  isRead: false,
  createdAt: new Date().toISOString(),
}

function openWebsite(notification: object, isAdmin = false) {
  vi.mocked(getNotifications).mockResolvedValue([{ ...HANDOVER, ...notification }])
  render(
    <AuthContext.Provider value={fakeAuth({ user: { id: 2 } as User, isAdmin })}>
      <CarCelebration />
    </AuthContext.Provider>,
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(markAsRead).mockResolvedValue()
})
afterEach(cleanup)

it('celebrates once when the car is handed over', async () => {
  openWebsite({})
  expect(await screen.findByText(HANDOVER.message)).toBeTruthy()

  fireEvent.click(screen.getByRole('button', { name: 'Let’s drive' }))

  expect(screen.queryByText(HANDOVER.message)).toBeNull()
  expect(markAsRead).toHaveBeenCalledWith(7)
})

it.each([
  ['a message that was read', { isRead: true }],
  ['another message', { title: 'Payment recorded' }],
  ['a message from last week', { createdAt: '2020-01-01T00:00:00.000Z' }],
])('does not celebrate for %s', async (_name, notification) => {
  openWebsite(notification)
  await waitFor(() => expect(getNotifications).toHaveBeenCalled())
  expect(screen.queryByRole('dialog')).toBeNull()
})

it('never shows the celebration to the admin', () => {
  openWebsite({}, true)
  expect(getNotifications).not.toHaveBeenCalled()
})
