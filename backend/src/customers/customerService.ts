import { HttpError } from '../errors/httpError.js'
import type { AccountStatus, PublicUser } from '../types/auth.js'
import { toOffset, toPaginated, type Paginated } from '../utils/pagination.js'
import { findCompanyDocumentsByCompanyId, type CompanyDocumentRow } from '../verification/companyDocumentRepository.js'
import { findUserDocumentsByUserId, type UserDocumentRow } from '../verification/userDocumentRepository.js'
import {
  findBookingsOfCustomer,
  findCustomerById,
  findCustomers,
  updateCustomerStatus,
  type CustomerBooking,
} from './customerRepository.js'
import type { ListCustomersQuery } from './customerValidation.js'

const CUSTOMER_NOT_FOUND_MESSAGE = 'Customer not found.'

export interface CustomerDetails extends PublicUser {
  documents: UserDocumentRow[]
  companyDocuments: CompanyDocumentRow[]
  bookings: CustomerBooking[]
}

export async function listCustomers(query: ListCustomersQuery): Promise<Paginated<PublicUser>> {
  const { page, limit, ...filters } = query
  const { rows, total } = await findCustomers(filters, limit, toOffset(page, limit))
  return toPaginated(rows, total, page, limit)
}

async function getCustomer(id: number): Promise<PublicUser> {
  const customer = await findCustomerById(id)
  if (!customer) {
    throw new HttpError(404, CUSTOMER_NOT_FOUND_MESSAGE)
  }
  return customer
}

export async function getCustomerDetails(id: number): Promise<CustomerDetails> {
  const customer = await getCustomer(id)

  const documents = await findUserDocumentsByUserId(id)
  const companyDocuments = customer.companyId ? await findCompanyDocumentsByCompanyId(customer.companyId) : []
  const bookings = await findBookingsOfCustomer(id)

  return { ...customer, documents, companyDocuments, bookings }
}

export async function changeCustomerStatus(
  id: number,
  newStatus: AccountStatus,
  adminId: number,
): Promise<PublicUser> {
  const wasUpdated = await updateCustomerStatus(id, newStatus, adminId)
  if (!wasUpdated) {
    throw new HttpError(404, CUSTOMER_NOT_FOUND_MESSAGE)
  }
  return getCustomer(id)
}
