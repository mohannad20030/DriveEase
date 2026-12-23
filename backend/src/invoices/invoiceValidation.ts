import { z } from 'zod'

const LARGEST_ID = 2_147_483_647
const BOOKING_ID_MESSAGE = 'Choose a booking.'

export const createInvoiceSchema = z.object({
  bookingId: z
    .number({ error: BOOKING_ID_MESSAGE })
    .int(BOOKING_ID_MESSAGE)
    .min(1, BOOKING_ID_MESSAGE)
    .max(LARGEST_ID, BOOKING_ID_MESSAGE),
})
