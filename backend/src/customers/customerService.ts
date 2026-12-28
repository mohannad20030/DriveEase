import { HttpError } from '../errors/httpError.js'
import type { AccountStatus, PublicUser } from '../types/auth.js'
import { toOffset, toPaginated, type Paginated } from '../utils/pagination.js'
import { findCompanyDocumentsByCompanyId, type CompanyDocumentRow } from '../verification/companyDocumentRepository.js'
import { keepCurrentDocuments } from '../verification/verificationPolicy.js'
import { findUserDocumentsByUserId, type UserDocumentRow } from '../verification/userDocumentRepository.js'
import { findBookingsOfCustomer, findCustomerById, findCustomers, updateCustomerStatus, type CustomerBooking, } from './customerRepository.js'
import type { ListCustomersQuery } from './customerValidation.js'

const CUSTOMER_NOT_FOUND_MESSAGE = 'Customer not found.'

export interface CustomerDetails extends PublicUser {
  documents: UserDocumentRow[]
  companyDocuments: CompanyDocumentRow[]
  bookings: CustomerBooking[]
}

// Gets one page of customers for the admin.
export async function listCustomers(query: ListCustomersQuery): Promise<Paginated<PublicUser>> {
  const { page, limit, ...filters } = query
  const { rows, total } = await findCustomers(filters, limit, toOffset(page, limit))
  return toPaginated(rows, total, page, limit)
}

// Gets a customer, or sends 404 if they do not exist.
async function getCustomer(id: number): Promise<PublicUser> {
  const customer = await findCustomerById(id)
  if (!customer) {
    throw new HttpError(404, CUSTOMER_NOT_FOUND_MESSAGE)
  }
  return customer
}

// Puts the customer, their documents, their company's documents and their bookings in one answer.
export async function getCustomerDetails(id: number): Promise<CustomerDetails> {
  const customer = await getCustomer(id)

  const documents = keepCurrentDocuments(await findUserDocumentsByUserId(id))
  const companyDocuments = customer.companyId
    ? keepCurrentDocuments(await findCompanyDocumentsByCompanyId(customer.companyId))
    : []
  const bookings = await findBookingsOfCustomer(id)

  return { ...customer, documents, companyDocuments, bookings }
}

// Changes the account status, then returns the updated customer.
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
