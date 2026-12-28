import { useState } from 'react'
import { getNotifications, markAsRead } from '../../api/notificationApi'
import { useAuth } from '../../hooks/useAuth'
import { useLiveFetch } from '../../hooks/useLiveFetch'
import type { Notification } from '../../types/notification'
import Button from '../common/Button'
import Modal from '../common/Modal'

const HANDOVER_TITLE = 'Enjoy your car!'
const ONE_DAY_MS = 24 * 60 * 60 * 1000
const COLORS = ['#ff2d3a', '#ffffff', '#ffb020', '#2ecc71', '#4da3ff']
const CONFETTI = Array.from({ length: 60 }, (_, index) => ({
  left: `${(index * 37) % 100}%`,
  background: COLORS[index % COLORS.length],
  animationDelay: `${(index % 12) * 0.2}s`,
}))

// Checks if this is a new message about a car that the customer just received.
function isNewHandover(notification: Notification): boolean {
  const age = Date.now() - new Date(notification.createdAt).getTime()
  return notification.title === HANDOVER_TITLE && !notification.isRead && age < ONE_DAY_MS
}

// Celebrates with the customer when the admin hands over the car.
export default function CarCelebration() {
  const { user, isAdmin } = useAuth()
  const isCustomer = user !== null && !isAdmin
  const notifications = useLiveFetch(() => (isCustomer ? getNotifications() : Promise.resolve([])), [isCustomer])
  const [closedIds, setClosedIds] = useState<number[]>([])

  const handovers = (notifications.data ?? []).filter(
    (notification) => isNewHandover(notification) && !closedIds.includes(notification.id),
  )

  // Closes the window and marks the messages as read, so it is shown only once.
  const close = () => {
    setClosedIds([...closedIds, ...handovers.map((handover) => handover.id)])
    handovers.forEach((handover) => markAsRead(handover.id).catch(() => undefined))
  }

  if (!isCustomer || handovers.length === 0) return null

  return (
    <>
      <Modal open title={HANDOVER_TITLE} onClose={close}>
        <div className="stack celebration">
          <span className="celebration-icon" aria-hidden="true">
            🎉
          </span>
          {handovers.map((handover) => (
            <p key={handover.id}>{handover.message}</p>
          ))}
          <div>
            <Button onClick={close}>Let’s drive</Button>
          </div>
        </div>
      </Modal>
      <div className="confetti" aria-hidden="true">
        {CONFETTI.map((style, index) => (
          <span key={index} style={style} />
        ))}
      </div>
    </>
  )
}
