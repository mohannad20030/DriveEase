import { useState } from 'react'
import { errorMessage } from '../../api/client'
import { getNotifications, markAllAsRead, markAsRead } from '../../api/notificationApi'
import Button from '../../components/common/Button'
import EmptyState from '../../components/common/EmptyState'
import ErrorMessage from '../../components/common/ErrorMessage'
import Loader from '../../components/common/Loader'
import PageTitle from '../../components/common/PageTitle'
import { useLiveFetch } from '../../hooks/useLiveFetch'
import { useToast } from '../../hooks/useToast'
import { formatDateTime, timeAgo } from '../../utils/formatDate'

// The page with the notifications.
export default function NotificationsPage() {
  const toast = useToast()
  const notifications = useLiveFetch(getNotifications)
  const [filter, setFilter] = useState<'all' | 'unread'>('all')
  const [busy, setBusy] = useState(false)
  const list = (notifications.data ?? []).filter((n) => filter === 'all' || !n.isRead)
  const unread = notifications.data?.filter((n) => !n.isRead).length ?? 0

  // Marks one notification as read.
  const read = async (id: number) => {
    try {
      await markAsRead(id)
      notifications.setData(notifications.data?.map((n) => (n.id === id ? { ...n, isRead: true } : n)) ?? null)
    } catch (err) {
      toast.show(errorMessage(err), 'error')
    }
  }

  // Marks all the notifications as read.
  const readAll = async () => {
    setBusy(true)
    try {
      await markAllAsRead()
      notifications.setData(notifications.data?.map((n) => ({ ...n, isRead: true })) ?? null)
    } catch (err) {
      toast.show(errorMessage(err), 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <PageTitle
        eyebrow="My account"
        title="Notifications"
        lead={unread ? `You have ${unread} unread notification${unread === 1 ? '' : 's'}.` : 'You’re all caught up.'}
        actions={
          <>
            <div className="segmented" style={{ marginBottom: 0 }}>
              <button type="button" className={filter === 'all' ? 'active' : ''} onClick={() => setFilter('all')}>
                All
              </button>
              <button type="button" className={filter === 'unread' ? 'active' : ''} onClick={() => setFilter('unread')}>
                Unread
              </button>
            </div>
            <Button variant="secondary" size="sm" onClick={readAll} loading={busy} disabled={!unread}>
              Mark all read
            </Button>
          </>
        }
      />
      {notifications.error ? (
        <ErrorMessage message={notifications.error} onRetry={notifications.reload} />
      ) : notifications.loading && !notifications.data ? (
        <Loader />
      ) : list.length === 0 ? (
        <section className="panel">
          <EmptyState title="Nothing here" message="We’ll notify you about verification, bookings and payments." />
        </section>
      ) : (
        list.map((n) => (
          <div key={n.id} className={`notification ${n.isRead ? '' : 'unread'}`}>
            <div className="notification-body">
              <h4>{n.title}</h4>
              <p>{n.message}</p>
              <time className="cell-sub" dateTime={n.createdAt} title={formatDateTime(n.createdAt)}>
                {timeAgo(n.createdAt)}
              </time>
            </div>
            {!n.isRead && (
              <button type="button" className="icon-btn" onClick={() => read(n.id)}>
                Mark read
              </button>
            )}
          </div>
        ))
      )}
    </>
  )
}
