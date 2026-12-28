import { fullNameProblem } from './validation'

export interface CardDetails {
  number: string
  holderName: string
  expiry: string
  cvv: string
}

export type CardErrors = Partial<Record<keyof CardDetails, string>>

export const EMPTY_CARD: CardDetails = { number: '', holderName: '', expiry: '', cvv: '' }

// Keeps only the digits of a text.
function onlyDigits(text: string): string {
  return text.replace(/\D/g, '')
}

// Adds a space after every 4 digits, and stops at 16 digits.
export function formatCardNumber(text: string): string {
  const digits = onlyDigits(text).slice(0, 16)
  const groupsOfFour = digits.match(/.{1,4}/g) ?? []
  return groupsOfFour.join(' ')
}

// Adds the slash of the expiry date, like 12/28.
export function formatExpiry(text: string): string {
  const digits = onlyDigits(text).slice(0, 4)
  if (digits.length <= 2) return digits
  return `${digits.slice(0, 2)}/${digits.slice(2)}`
}

// Keeps only 3 digits.
export function formatCvv(text: string): string {
  return onlyDigits(text).slice(0, 3)
}

// A calculation that all card numbers must pass. It finds typing mistakes.
function passesLuhnCheck(digits: string): boolean {
  let sum = 0
  const digitsFromTheEnd = [...digits].reverse().map(Number)

  digitsFromTheEnd.forEach((digit, index) => {
    const isEverySecondDigit = index % 2 === 1
    const value = isEverySecondDigit ? digit * 2 : digit
    sum += value > 9 ? value - 9 : value
  })

  return sum % 10 === 0
}

// Checks the card number. Returns the problem, or null if it is correct.
function numberProblem(cardNumber: string): string | null {
  const digits = onlyDigits(cardNumber)
  if (digits.length !== 16) return 'Enter the 16 digits of the card.'
  if (/^0+$/.test(digits) || !passesLuhnCheck(digits)) return 'This card number is not correct.'
  return null
}

// Checks the expiry date. Returns the problem, or null if it is correct.
function expiryProblem(expiry: string, today: Date): string | null {
  if (!/^\d{2}\/\d{2}$/.test(expiry)) return 'Write it as MM/YY.'

  const month = Number(expiry.slice(0, 2))
  const year = 2000 + Number(expiry.slice(3))
  if (month < 1 || month > 12) return 'The month must be from 01 to 12.'

  const firstDayAfterExpiry = new Date(year, month, 1)
  if (today >= firstDayAfterExpiry) return 'This card has expired.'
  return null
}

// Checks the CVV. Returns the problem, or null if it is correct.
function cvvProblem(cvv: string): string | null {
  return cvv.length === 3 ? null : 'Enter the 3 digits.'
}

// Checks all the card details and returns the errors. No errors means that the card is correct.
export function findCardErrors(card: CardDetails, today = new Date()): CardErrors {
  const problems = {
    number: numberProblem(card.number),
    holderName: fullNameProblem(card.holderName),
    expiry: expiryProblem(card.expiry, today),
    cvv: cvvProblem(card.cvv),
  }

  const errors: CardErrors = {}
  if (problems.number) errors.number = problems.number
  if (problems.holderName) errors.holderName = problems.holderName
  if (problems.expiry) errors.expiry = problems.expiry
  if (problems.cvv) errors.cvv = problems.cvv
  return errors
}
