const COLORS: Record<string, 'green' | 'amber' | 'red' | 'blue' | 'gray'> = {
  Active: 'green',
  Approved: 'green',
  Paid: 'green',
  Completed: 'green',
  Delivered: 'green',
  Returned: 'gray',
  'Picked Up': 'blue',
  Verified: 'green',
  Pending: 'amber',
  Scheduled: 'blue',
  'In Progress': 'amber',
  'Out for Delivery': 'blue',
  Unpaid: 'amber',
  Invited: 'amber',
  Declined: 'gray',
  'Resubmission Required': 'amber',
  'Under Maintenance': 'amber',
  Rejected: 'red',
  Cancelled: 'gray',
  Expired: 'gray',
  Failed: 'red',
  Refunded: 'blue',
  Suspended: 'red',
  Deactivated: 'gray',
  Removed: 'gray',
  Inactive: 'gray',
  Retired: 'gray',
  'Not verified': 'red',
}

// Shows a status with its color, for example Paid in green.
export default function StatusBadge({ status }: { status: string }) {
  return <span className={`badge badge-${COLORS[status] ?? 'gray'}`}>{status}</span>
}
