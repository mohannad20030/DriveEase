export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
export const PHONE_PATTERN = /^[+\d][\d\s-]{6,}$/

const LETTERS_AND_SPACES = /^[\p{L}\p{M} ]+$/u

export function fullNameProblem(fullName: string): string | null {
  const name = fullName.trim()
  if (name.length < 2) return 'Enter your full name.'
  if (!LETTERS_AND_SPACES.test(name)) return 'Use only letters and spaces.'
  return null
}

export function passwordProblem(password: string): string | null {
  if (password.length < 8) return 'Use at least 8 characters.'
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) return 'Use both letters and numbers.'
  return null
}
