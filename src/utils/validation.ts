export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
export const PHONE_PATTERN = /^[+\d][\d\s-]{6,}$/

const TRANSFER_REFERENCE_PATTERN = /^[A-Za-z0-9-]{6,30}$/
const LETTERS_AND_SPACES = /^[\p{L}\p{M} ]+$/u

// Checks a name. Returns the problem, or null if it is correct.
export function fullNameProblem(fullName: string): string | null {
  const name = fullName.trim()
  if (name.length < 2) return 'Enter your full name.'
  if (!LETTERS_AND_SPACES.test(name)) return 'Use only letters and spaces.'
  return null
}

// Checks a password. Returns the problem, or null if it is correct.
export function passwordProblem(password: string): string | null {
  if (password.length < 8) return 'Use at least 8 characters.'
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) return 'Use both letters and numbers.'
  return null
}

// Checks a transfer reference. Returns the problem, or null if it is correct.
export function transferReferenceProblem(reference: string): string | null {
  if (reference.trim() === '') return 'Enter the transfer reference.'
  if (!TRANSFER_REFERENCE_PATTERN.test(reference.trim())) return 'Use 6 to 30 letters, numbers or dashes.'
  return null
}
