import { withTransaction } from '../db/database.js'
import { HttpError } from '../errors/httpError.js'
import { toOffset, toPaginated, type Paginated } from '../utils/pagination.js'
import {
  findPayments,
  lockPaymentStatus,
  updatePaymentStatus,
  type Payment,
  type PaymentStatus,
} from './paymentRepository.js'
import type { ListPaymentsQuery } from './paymentValidation.js'

export async function listPayments(query: ListPaymentsQuery): Promise<Paginated<Payment>> {
  const { page, limit, ...filters } = query
  const { rows, total } = await findPayments(filters, limit, toOffset(page, limit))
  return toPaginated(rows, total, page, limit)
}

export function changePaymentStatus(paymentId: number, newStatus: PaymentStatus): Promise<Payment> {
  return withTransaction(async (client) => {
    const currentStatus = await lockPaymentStatus(client, paymentId)

    if (!currentStatus) {
      throw new HttpError(404, 'Payment not found.')
    }

    const wasPaid = currentStatus === 'Paid' || currentStatus === 'Refunded'
    if (newStatus === 'Refunded' && !wasPaid) {
      throw new HttpError(409, 'Only a paid payment can be refunded.')
    }

    return updatePaymentStatus(client, paymentId, newStatus)
  })
}
