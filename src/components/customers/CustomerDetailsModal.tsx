import { getCustomerDetails } from '../../api/userApi'
import { useFetch } from '../../hooks/useFetch'
import type { CustomerDetails } from '../../types/user'
import { formatDate } from '../../utils/formatDate'
import { formatPrice } from '../../utils/formatPrice'
import ErrorMessage from '../common/ErrorMessage'
import Loader from '../common/Loader'
import Modal from '../common/Modal'
import StatusBadge from '../common/StatusBadge'
import Table from '../common/Table'
import DocumentCard from '../documents/DocumentCard'

interface CustomerDetailsModalProps {
  customerId: number | null
  onClose: () => void
}

// The window where the admin sees one customer.
export default function CustomerDetailsModal({ customerId, onClose }: CustomerDetailsModalProps) {
  const details = useFetch(async () => {
    if (customerId === null) return null
    return getCustomerDetails(customerId)
  }, [customerId])

  const customer = details.data
  const customerIsLoaded = customer !== null && customer.id === customerId

  return (
    <Modal open={customerId !== null} title="Customer details" onClose={onClose} wide>
      {details.error && <ErrorMessage message={details.error} onRetry={details.reload} />}
      {!details.error && !customerIsLoaded && <Loader />}
      {!details.error && customerIsLoaded && <CustomerInfo customer={customer} />}
    </Modal>
  )
}

// Shows the details, the documents and the bookings of the customer.
function CustomerInfo({ customer }: { customer: CustomerDetails }) {
  const allDocuments = [...customer.documents, ...customer.companyDocuments]

  return (
    <div className="stack customer-details">
      <div className="row-between">
        <div>
          <strong style={{ color: '#fff', fontSize: 18 }}>{customer.fullName}</strong>
          <span className="cell-sub">{customer.email}</span>
        </div>
        <div className="table-actions">
          <StatusBadge status={customer.accountStatus} />
          <StatusBadge status={customer.isVerified ? 'Verified' : 'Not verified'} />
        </div>
      </div>
      <p className="muted">
        {customer.customerType ?? 'Customer'} · {customer.phone ?? 'No phone'} · joined {formatDate(customer.createdAt)}
      </p>

      <h3>Documents</h3>
      {allDocuments.length === 0 ? (
        <p className="muted">This customer has not uploaded any documents.</p>
      ) : (
        <div className="doc-grid">
          {customer.documents.map((document) => (
            <DocumentCard key={`personal-${document.id}`} document={document} />
          ))}
          {customer.companyDocuments.map((document) => (
            <DocumentCard key={`company-${document.id}`} document={document} />
          ))}
        </div>
      )}

      <h3>Bookings</h3>
      <Table
        rows={customer.bookings}
        rowKey={(booking) => booking.id}
        emptyText="This customer has no bookings."
        columns={[
          { key: 'id', header: 'Booking', render: (booking) => <span className="strong">#{booking.id}</span> },
          { key: 'cars', header: 'Cars', render: (booking) => booking.cars || '—' },
          { key: 'date', header: 'Requested', render: (booking) => formatDate(booking.createdAt) },
          { key: 'total', header: 'Total', render: (booking) => formatPrice(booking.totalAmount) },
          { key: 'status', header: 'Status', render: (booking) => <StatusBadge status={booking.bookingStatus} /> },
        ]}
      />
    </div>
  )
}
