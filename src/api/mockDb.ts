/**
 * In-browser mock database used while the Express backend is not ready.
 * Turn it on with VITE_USE_MOCKS=true in .env. Changes are saved in localStorage,
 * so they survive a page refresh. Call resetMockDb() (or clear site data) to start over.
 *
 * Demo accounts (mock only):
 *   admin@driveease.com      / Admin@2026     (Admin)
 *   sara@example.com         / Customer@2026  (verified individual)
 *   karim@fastlogistics.com  / Company@2026   (verified company manager)
 *   rami@fastlogistics.com   / Driver@2026    (verified company driver)
 *   omar@example.com         / Customer@2026  (individual waiting for verification)
 */
import { ApiError, getToken } from './client'
import type { Paginated } from '../types/api'
import type { User } from '../types/user'
import type { Company, CompanyMember } from '../types/company'
import type { CompanyDocument, UserDocument } from '../types/document'
import type { Car, Category, Feature } from '../types/car'
import type { Booking } from '../types/booking'
import type { Maintenance } from '../types/maintenance'
import type { Payment } from '../types/payment'
import type { Invoice } from '../types/invoice'
import type { ActivityLog, Notification } from '../types/notification'
import { ACTIVE_ITEM_STATUSES, ACTIVE_MAINTENANCE_STATUSES } from '../utils/constants'
import { rangesOverlap } from '../utils/calculateRentalPrice'

const STORAGE_KEY = 'driveease-mock-db-v1'
const APEX = 'https://apexmotors-pro.vercel.app/assets/'

export interface MockUser extends User {
  password: string
}

export interface MockDb {
  users: MockUser[]
  companies: (Company & { managerUserId: number })[]
  members: Omit<CompanyMember, 'fullName' | 'email' | 'phone' | 'isVerified'>[]
  userDocuments: UserDocument[]
  companyDocuments: CompanyDocument[]
  categories: Category[]
  features: Feature[]
  cars: Omit<Car, 'categoryName'>[]
  bookings: Omit<Booking, 'customerName' | 'customerEmail' | 'companyName' | 'isPaid'>[]
  maintenance: Omit<Maintenance, 'carName'>[]
  payments: Omit<Payment, 'customerName'>[]
  invoices: Omit<Invoice, 'customerName'>[]
  notifications: Notification[]
  activityLogs: Omit<ActivityLog, 'userName'>[]
  seq: number
}

const day = 24 * 60 * 60 * 1000
const iso = (offsetDays: number, hour = 10) => {
  const d = new Date(Date.now() + offsetDays * day)
  d.setHours(hour, 0, 0, 0)
  return d.toISOString()
}

function seed(): MockDb {
  const features: Feature[] = [
    'GPS',
    'Bluetooth',
    'Parking Sensors',
    'Air Conditioning',
    'Leather Seats',
    'Airbags',
    'ABS',
  ].map((name, i) => ({ id: i + 1, name, description: null }))
  const f = (...names: string[]) => features.filter((x) => names.includes(x.name))
  const all = f('GPS', 'Bluetooth', 'Parking Sensors', 'Air Conditioning', 'Leather Seats', 'Airbags', 'ABS')
  const basic = f('Bluetooth', 'Air Conditioning', 'Airbags', 'ABS')

  const categories: Category[] = [
    { id: 1, name: 'Economy', description: 'Small, fuel-efficient cars for the city' },
    { id: 2, name: 'Sports', description: 'Fast, agile cars for drivers who love the road' },
    { id: 3, name: 'Supercar', description: 'Exotic performance cars' },
    { id: 4, name: 'Luxury', description: 'Premium comfort for business and events' },
    { id: 5, name: 'SUV', description: 'Spacious cars for families and trips' },
    { id: 6, name: 'Electric', description: 'Zero-emission electric cars' },
  ]

  type Seed = [string, string, number, number, string, string, number, string, string, number, number, number, string, string]
  const rows: Seed[] = [
    ['Toyota', 'Camry', 2022, 1, 'White', '2020-toyta-camry-avif-IprBBGsW.avif', 45, 'Automatic', 'Petrol', 5, 4, 203, '2.5L', 'basic'],
    ['BMW', '3 Series', 2024, 4, 'Grey', '2026-BMW-3-Series--B6PHMfcD.avif', 95, 'Automatic', 'Petrol', 5, 4, 255, '2.0L', 'all'],
    ['Mercedes-Benz', 'C-Class', 2023, 4, 'Red', 'Mercedes%20C%20Class%20EV%20red-CeRqUq_g.jpg', 110, 'Automatic', 'Hybrid', 5, 4, 255, '2.0L', 'all'],
    ['Range Rover', 'Evoque', 2025, 5, 'Silver', 'RangRover-manual-silver-BqPfoZ3T.png', 130, 'Automatic', 'Diesel', 5, 5, 246, '2.0L', 'all'],
    ['Porsche', '911 GT3 RS', 2025, 2, 'Pink', 'porsche911gt3rs-pink-DgeSHB57.jpg', 650, 'Automatic', 'Petrol', 2, 2, 518, '4.0L', 'all'],
    ['McLaren', '720S', 2022, 3, 'Blue', 'McLaren-720s-blue-Dhwd-Ftk.jpg', 900, 'Automatic', 'Petrol', 2, 2, 710, '4.0L', 'all'],
    ['Jeep', 'Gladiator', 2024, 5, 'Grey', 'jeepgladiator-nardogray-DSC2bQPc.jpg', 120, 'Manual', 'Petrol', 5, 4, 285, '3.6L', 'basic'],
    ['BMW', 'M4 Competition', 2023, 2, 'Black', 'BMWM4G82black-D7pI0xEy.jpg', 380, 'Automatic', 'Petrol', 4, 2, 503, '3.0L', 'all'],
    ['Lamborghini', 'Huracan EVO', 2022, 3, 'Orange', 'lamborghiniImage-DdEcKWIc.jpg', 1100, 'Automatic', 'Petrol', 2, 2, 631, '5.2L', 'all'],
    ['Tesla', 'Model S Plaid', 2024, 6, 'Dark blue', 'tesla-model-s-plaid-darkblue-DQsGLJ8L.jpg', 220, 'Automatic', 'Electric', 5, 4, 1020, 'Electric', 'all'],
    ['Porsche', 'Taycan Turbo S', 2025, 6, 'Grey', 'porsche-taycan-turbo-s-grey-Do0PxDW1.jpg', 480, 'Automatic', 'Electric', 4, 4, 750, 'Electric', 'all'],
    ['Toyota', 'Land Cruiser GR Sport', 2025, 5, 'Black', 'toyota-land-cruiser-gr-sport-black-iDHugwbd.jpg', 190, 'Automatic', 'Diesel', 7, 5, 305, '3.3L', 'all'],
    ['Mercedes-Benz', 'S 580 e', 2022, 4, 'Silver', 'mercedes-s580e-silver-wbGcZLt1.jpg', 260, 'Automatic', 'Hybrid', 5, 4, 503, '3.0L', 'all'],
    ['Honda', 'Accord', 2023, 1, 'White', 'honda-accord-white.jpg', 50, 'Automatic', 'Hybrid', 5, 4, 204, '2.0L', 'basic'],
  ]

  const cars: MockDb['cars'] = rows.map((r, i) => {
    const [brand, model, year, categoryId, color, img, daily, transmission, fuelType, seats, doors, hp, engine, feat] = r
    const id = i + 1
    return {
      id,
      categoryId,
      brand,
      model,
      year,
      licensePlate: `B-${(482310 + id * 1379).toString().slice(0, 6)}`,
      color,
      description: `The ${brand} ${model} combines ${
        categoryId === 2 || categoryId === 3 ? 'track-ready performance' : 'everyday comfort'
      } with modern safety features. Cleaned, inspected and fully insured before every rental.`,
      dailyPrice: daily,
      weeklyPrice: Math.round(daily * 6),
      monthlyPrice: Math.round(daily * 22),
      transmission,
      fuelType,
      engineCapacity: engine,
      horsepower: hp,
      fuelConsumption: fuelType === 'Electric' ? null : Math.round((6 + hp / 120) * 10) / 10,
      seats,
      doors,
      mileagePolicy: daily > 300 ? '150 km/day, $2 per extra km' : 'Unlimited mileage',
      carStatus: id === 9 ? 'Under Maintenance' : 'Active',
      createdAt: iso(-60 + id),
      images: [
        {
          id: id * 10,
          carId: id,
          imageUrl: img.startsWith('honda') ? 'https://images.unsplash.com/photo-1503376780353-7e6692767b70?auto=format&fit=crop&w=1200&q=80' : APEX + img,
          imageType: 'Exterior',
          isPrimary: true,
        },
      ],
      features: feat === 'all' ? all : basic,
    }
  })

  const users: MockUser[] = [
    { id: 1, fullName: 'DriveEase Admin', email: 'admin@driveease.com', password: 'Admin@2026', phone: '+961 1 000 000', role: 'Admin', accountStatus: 'Active', profileImageUrl: null, createdAt: iso(-120), customerType: null, companyId: null, isVerified: true },
    { id: 2, fullName: 'Sara Haddad', email: 'sara@example.com', password: 'Customer@2026', phone: '+961 70 123 456', role: 'Customer', accountStatus: 'Active', profileImageUrl: null, createdAt: iso(-90), customerType: 'Individual', companyId: null, isVerified: true },
    { id: 3, fullName: 'Karim Mansour', email: 'karim@fastlogistics.com', password: 'Company@2026', phone: '+961 71 222 333', role: 'Customer', accountStatus: 'Active', profileImageUrl: null, createdAt: iso(-80), customerType: 'Company', companyId: 1, isVerified: true },
    { id: 4, fullName: 'Rami Khoury', email: 'rami@fastlogistics.com', password: 'Driver@2026', phone: '+961 76 555 111', role: 'Customer', accountStatus: 'Active', profileImageUrl: null, createdAt: iso(-70), customerType: 'Individual', companyId: null, isVerified: true },
    { id: 5, fullName: 'Lina Saab', email: 'lina@example.com', password: 'Customer@2026', phone: '+961 78 444 909', role: 'Customer', accountStatus: 'Active', profileImageUrl: null, createdAt: iso(-12), customerType: 'Individual', companyId: null, isVerified: false },
    { id: 6, fullName: 'Omar Fares', email: 'omar@example.com', password: 'Customer@2026', phone: '+961 3 987 654', role: 'Customer', accountStatus: 'Pending', profileImageUrl: null, createdAt: iso(-3), customerType: 'Individual', companyId: null, isVerified: false },
  ]

  const doc = (id: number, userId: number, documentType: UserDocument['documentType'], side: UserDocument['documentSide'], status: UserDocument['verificationStatus'], uploadedDaysAgo: number): UserDocument => ({
    id,
    userId,
    documentType,
    documentSide: side,
    fileUrl: 'https://images.unsplash.com/photo-1554224155-6726b3ff858f?auto=format&fit=crop&w=900&q=70',
    verificationStatus: status,
    expiryDate: iso(700).slice(0, 10),
    uploadedAt: iso(-uploadedDaysAgo),
    reviewNotes: null,
  })

  const userDocuments: UserDocument[] = [
    doc(1, 2, 'National ID', 'Front', 'Approved', 85),
    doc(2, 2, 'Driving License', 'Front', 'Approved', 85),
    doc(3, 2, 'Driving License', 'Back', 'Approved', 85),
    doc(4, 3, 'Passport', null, 'Approved', 78),
    doc(5, 3, 'Driving License', 'Front', 'Approved', 78),
    doc(6, 3, 'Driving License', 'Back', 'Approved', 78),
    doc(7, 4, 'National ID', 'Front', 'Approved', 68),
    doc(8, 4, 'Driving License', 'Front', 'Approved', 68),
    doc(9, 4, 'Driving License', 'Back', 'Approved', 68),
    doc(10, 6, 'National ID', 'Front', 'Pending', 2),
    doc(11, 6, 'Driving License', 'Front', 'Pending', 2),
    doc(12, 6, 'Driving License', 'Back', 'Pending', 2),
    doc(13, 5, 'Passport', null, 'Resubmission Required', 10),
  ]
  userDocuments[12].reviewNotes = 'The photo is blurry. Please upload a clearer scan.'

  const bookings: MockDb['bookings'] = [
    {
      id: 1, userId: 2, companyId: null, bookingStatus: 'Completed', totalAmount: 570, createdAt: iso(-40),
      holdExpiresAt: null, reviewedBy: 1, reviewedAt: iso(-39), adminNotes: null,
      items: [{ id: 1, bookingId: 1, carId: 2, carName: 'BMW 3 Series', carImage: cars[1].images[0].imageUrl, startDate: iso(-35), endDate: iso(-29), dailyPriceSnapshot: 95, itemStatus: 'Completed', itemTotal: 570,
        location: { id: 1, bookingItemId: 1, pickupType: 'Office', pickupAddress: 'DriveEase HQ, Beirut', deliveryAddress: null, deliveryStatus: 'Returned', scheduledTime: iso(-35), deliveryFee: 0 }, drivers: [] }],
    },
    {
      id: 2, userId: 2, companyId: null, bookingStatus: 'Approved', totalAmount: 685, createdAt: iso(-2),
      holdExpiresAt: null, reviewedBy: 1, reviewedAt: iso(-1), adminNotes: 'Approved. Enjoy your trip!',
      items: [{ id: 2, bookingId: 2, carId: 10, carName: 'Tesla Model S Plaid', carImage: cars[9].images[0].imageUrl, startDate: iso(5), endDate: iso(8), dailyPriceSnapshot: 220, itemStatus: 'Approved', itemTotal: 685,
        location: { id: 2, bookingItemId: 2, pickupType: 'Delivery', pickupAddress: null, deliveryAddress: 'Hamra Street, Beirut', deliveryStatus: 'Scheduled', scheduledTime: iso(5, 9), deliveryFee: 25 }, drivers: [] }],
    },
    {
      id: 3, userId: 3, companyId: 1, bookingStatus: 'Pending', totalAmount: 1150, createdAt: iso(0, 8),
      holdExpiresAt: iso(1, 8), reviewedBy: null, reviewedAt: null, adminNotes: null,
      items: [
        { id: 3, bookingId: 3, carId: 4, carName: 'Range Rover Evoque', carImage: cars[3].images[0].imageUrl, startDate: iso(3), endDate: iso(8), dailyPriceSnapshot: 130, itemStatus: 'Pending', itemTotal: 650,
          location: { id: 3, bookingItemId: 3, pickupType: 'Office', pickupAddress: 'DriveEase HQ, Beirut', deliveryAddress: null, deliveryStatus: 'Pending', scheduledTime: null, deliveryFee: 0 }, drivers: [{ id: 1, driverUserId: 4, fullName: 'Rami Khoury' }] },
        { id: 4, bookingId: 3, carId: 12, carName: 'Toyota Land Cruiser GR Sport', carImage: cars[11].images[0].imageUrl, startDate: iso(4), endDate: iso(6), dailyPriceSnapshot: 190, itemStatus: 'Pending', itemTotal: 405,
          location: { id: 4, bookingItemId: 4, pickupType: 'Delivery', pickupAddress: null, deliveryAddress: 'Fast Logistics warehouse, Saida', deliveryStatus: 'Pending', scheduledTime: null, deliveryFee: 25 }, drivers: [{ id: 2, driverUserId: 3, fullName: 'Karim Mansour' }] },
      ],
    },
  ]
  bookings[2].totalAmount = 650 + 405

  return {
    users,
    companies: [{ id: 1, customerProfileId: 3, managerUserId: 3, companyName: 'Fast Logistics SAL', registrationNumber: 'CR-2019-55821', address: 'Riad El Solh Street, Saida', contactEmail: 'fleet@fastlogistics.com', contactPhone: '+961 7 720 000' }],
    members: [
      { id: 1, companyId: 1, userId: 4, membershipStatus: 'Active' },
      { id: 2, companyId: 1, userId: 5, membershipStatus: 'Pending' },
    ],
    userDocuments,
    companyDocuments: [
      { id: 1, companyId: 1, documentType: 'Commercial Registration', fileUrl: 'https://images.unsplash.com/photo-1586281380349-632531db7ed4?auto=format&fit=crop&w=900&q=70', verificationStatus: 'Approved', uploadedAt: iso(-78), reviewNotes: null },
      { id: 2, companyId: 1, documentType: 'Tax Certificate', fileUrl: 'https://images.unsplash.com/photo-1586281380349-632531db7ed4?auto=format&fit=crop&w=900&q=70', verificationStatus: 'Pending', uploadedAt: iso(-1), reviewNotes: null },
    ],
    categories,
    features,
    cars,
    bookings,
    maintenance: [
      { id: 1, carId: 9, startDate: iso(-1), endDate: iso(4), description: 'Brake pads and annual service', maintenanceStatus: 'In Progress' },
      { id: 2, carId: 6, startDate: iso(20), endDate: iso(22), description: 'Tyre replacement', maintenanceStatus: 'Scheduled' },
    ],
    payments: [
      { id: 1, bookingId: 1, amount: 570, paymentMethod: 'Card', paymentStatus: 'Paid', transactionReference: 'TXN-84KD2LQ', createdAt: iso(-38) },
    ],
    invoices: [
      { id: 1, bookingId: 1, invoiceNumber: 'INV-2026-0001', totalAmount: 570, issueDate: iso(-38), invoiceStatus: 'Paid' },
      { id: 2, bookingId: 2, invoiceNumber: 'INV-2026-0002', totalAmount: 685, issueDate: iso(-1), invoiceStatus: 'Unpaid' },
    ],
    notifications: [
      { id: 1, userId: 2, title: 'Booking approved', message: 'Your booking #2 for the Tesla Model S Plaid was approved. You can now pay for it.', isRead: false, createdAt: iso(-1) },
      { id: 2, userId: 2, title: 'Verification approved', message: 'Your documents were approved. You can now book cars.', isRead: true, createdAt: iso(-84) },
      { id: 3, userId: 3, title: 'Booking submitted', message: 'Your booking #3 is waiting for approval. The cars are held for 24 hours.', isRead: false, createdAt: iso(0, 8) },
      { id: 4, userId: 3, title: 'New join request', message: 'Lina Saab asked to join Fast Logistics SAL.', isRead: false, createdAt: iso(-2) },
      { id: 5, userId: 6, title: 'Welcome to DriveEase', message: 'Upload your ID and driving license so we can verify your account.', isRead: false, createdAt: iso(-3) },
      { id: 6, userId: 5, title: 'Document needs resubmission', message: 'Your passport photo is blurry. Please upload a clearer scan.', isRead: false, createdAt: iso(-9) },
    ],
    activityLogs: [
      { id: 1, userId: 6, action: 'Registered', entity: 'users', entityId: 6, createdAt: iso(-3) },
      { id: 2, userId: 6, action: 'Uploaded document', entity: 'user_documents', entityId: 10, createdAt: iso(-2) },
      { id: 3, userId: 3, action: 'Created booking', entity: 'bookings', entityId: 3, createdAt: iso(0, 8) },
      { id: 4, userId: 1, action: 'Approved booking', entity: 'bookings', entityId: 2, createdAt: iso(-1) },
      { id: 5, userId: 1, action: 'Scheduled maintenance', entity: 'maintenance', entityId: 2, createdAt: iso(-1) },
      { id: 6, userId: 2, action: 'Paid booking', entity: 'payments', entityId: 1, createdAt: iso(-38) },
    ],
    seq: 1000,
  }
}

let cache: MockDb | null = null

export function db(): MockDb {
  if (cache) return cache
  const saved = localStorage.getItem(STORAGE_KEY)
  cache = saved ? (JSON.parse(saved) as MockDb) : seed()
  return cache
}

export function save(): void {
  if (cache) localStorage.setItem(STORAGE_KEY, JSON.stringify(cache))
}

export function resetMockDb(): void {
  cache = seed()
  save()
}

export function nextId(): number {
  const d = db()
  d.seq += 1
  return d.seq
}

export function now(): string {
  return new Date().toISOString()
}

/** Mock tokens look like "mock-<userId>". */
export function tokenFor(userId: number): string {
  return `mock-${userId}`
}

export function currentUser(required = true): MockUser | null {
  const token = getToken()
  const id = token?.startsWith('mock-') ? Number(token.slice(5)) : NaN
  const user = db().users.find((u) => u.id === id) ?? null
  if (!user && required) throw new ApiError(401, 'Please log in to continue.')
  if (user && (user.accountStatus === 'Suspended' || user.accountStatus === 'Deactivated')) {
    throw new ApiError(403, `Your account is ${user.accountStatus.toLowerCase()}. Contact support.`)
  }
  return user
}

export function requireAdmin(): MockUser {
  const user = currentUser()!
  if (user.role !== 'Admin') throw new ApiError(403, 'Only administrators can do this.')
  return user
}

export function publicUser(user: MockUser): User {
  const { password: _password, ...rest } = user
  void _password
  return { ...rest, isVerified: isUserVerified(user.id) }
}

export function notFound(what: string): never {
  throw new ApiError(404, `${what} not found.`)
}

export function paginate<T>(items: T[], page = 1, limit = 10): Paginated<T> {
  const total = items.length
  const totalPages = Math.max(1, Math.ceil(total / limit))
  const safePage = Math.min(Math.max(1, page), totalPages)
  return { data: items.slice((safePage - 1) * limit, safePage * limit), page: safePage, limit, total, totalPages }
}

export function includesText(haystack: (string | null | undefined)[], needle?: string): boolean {
  if (!needle) return true
  const q = needle.toLowerCase().trim()
  return haystack.some((h) => h?.toLowerCase().includes(q))
}

export function notify(userId: number, title: string, message: string): void {
  db().notifications.unshift({ id: nextId(), userId, title, message, isRead: false, createdAt: now() })
}

export function log(userId: number | null, action: string, entity: string, entityId: number | null): void {
  db().activityLogs.unshift({ id: nextId(), userId, action, entity, entityId, createdAt: now() })
}

/** Individuals: ID or passport + both sides of the license approved. Companies also need an approved company document. */
export function isUserVerified(userId: number): boolean {
  const d = db()
  const user = d.users.find((u) => u.id === userId)
  if (!user) return false
  if (user.role === 'Admin') return true
  const docs = d.userDocuments.filter((x) => x.userId === userId && x.verificationStatus === 'Approved')
  const hasIdentity = docs.some((x) => x.documentType === 'National ID' || x.documentType === 'Passport')
  const hasFront = docs.some((x) => x.documentType === 'Driving License' && x.documentSide === 'Front')
  const hasBack = docs.some((x) => x.documentType === 'Driving License' && x.documentSide === 'Back')
  let ok = hasIdentity && hasFront && hasBack
  if (ok && user.customerType === 'Company' && user.companyId) {
    ok = d.companyDocuments.some((x) => x.companyId === user.companyId && x.verificationStatus === 'Approved')
  }
  return ok
}

export function carName(carId: number): string {
  const car = db().cars.find((c) => c.id === carId)
  return car ? `${car.brand} ${car.model}` : `Car #${carId}`
}

export function userName(userId: number | null): string | null {
  if (userId === null) return null
  return db().users.find((u) => u.id === userId)?.fullName ?? null
}

/** Returns the reason a car can't be booked for a period, or null when it is free. */
export function carConflict(carId: number, start: string, end: string, ignoreBookingId?: number): string | null {
  const d = db()
  const car = d.cars.find((c) => c.id === carId)
  if (!car) return 'This car does not exist.'
  if (car.carStatus === 'Inactive' || car.carStatus === 'Retired') return 'This car is not available for rent.'
  if (new Date(end) <= new Date(start)) return 'The end date must be after the start date.'
  if (new Date(start) < new Date(Date.now() - 60 * 60 * 1000)) return 'The start date cannot be in the past.'
  const nowMs = Date.now()
  for (const booking of d.bookings) {
    if (booking.id === ignoreBookingId) continue
    const holdExpired = booking.bookingStatus === 'Pending' && booking.holdExpiresAt && new Date(booking.holdExpiresAt).getTime() < nowMs
    if (holdExpired) continue
    for (const item of booking.items) {
      if (item.carId === carId && ACTIVE_ITEM_STATUSES.includes(item.itemStatus) && rangesOverlap(item.startDate, item.endDate, start, end)) {
        return 'This car is already booked for part of these dates.'
      }
    }
  }
  for (const m of d.maintenance) {
    if (m.carId === carId && ACTIVE_MAINTENANCE_STATUSES.includes(m.maintenanceStatus) && rangesOverlap(m.startDate, m.endDate, start, end)) {
      return 'This car is under maintenance during these dates.'
    }
  }
  return null
}

/** Marks pending bookings whose 24-hour hold has passed as Expired, releasing their cars. */
export function expireHolds(): void {
  const d = db()
  let changed = false
  for (const booking of d.bookings) {
    if (booking.bookingStatus === 'Pending' && booking.holdExpiresAt && new Date(booking.holdExpiresAt) < new Date()) {
      booking.bookingStatus = 'Expired'
      booking.items.forEach((i) => (i.itemStatus = 'Expired'))
      notify(booking.userId, 'Booking expired', `Booking #${booking.id} was not reviewed in time and its hold was released.`)
      changed = true
    }
  }
  if (changed) save()
}
