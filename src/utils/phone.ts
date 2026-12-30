import { getCountries, getCountryCallingCode, isValidPhoneNumber, parsePhoneNumberFromString, type CountryCode } from 'libphonenumber-js/max'

export type { CountryCode }

export interface Country {
  code: CountryCode
  name: string
  callingCode: string
}

export interface PhoneParts {
  country: CountryCode
  number: string
}

const DEFAULT_COUNTRY: CountryCode = 'LB'
const countryNames = new Intl.DisplayNames(['en'], { type: 'region' })

// All the countries, sorted by name.
export const COUNTRIES: Country[] = getCountries()
  .map((code) => ({ code, name: countryNames.of(code) ?? code, callingCode: `+${getCountryCallingCode(code)}` }))
  .sort((a, b) => a.name.localeCompare(b.name))

// Finds the countries by name or by code, for example "leb" or "961".
export function searchCountries(search: string): Country[] {
  const text = search.trim().toLowerCase()
  return COUNTRIES.filter((country) => country.name.toLowerCase().includes(text) || country.callingCode.includes(text))
}

// Splits a saved phone into its country and its number: +96170123456 becomes LB and 70123456.
export function splitPhone(phone: string): PhoneParts {
  const parsed = parsePhoneNumberFromString(phone, DEFAULT_COUNTRY)
  if (!parsed?.country || !parsed.isValid()) return { country: DEFAULT_COUNTRY, number: phone }
  return { country: parsed.country, number: parsed.nationalNumber }
}

// Joins the country code and the number: LB and 70 123 456 become +96170123456.
export function joinPhone({ country, number }: PhoneParts): string {
  if (number.trim() === '') return ''
  const parsed = parsePhoneNumberFromString(number, country)
  return parsed?.number ?? `+${getCountryCallingCode(country)}${number.trim()}`
}

// Checks that the phone is a real number of its country.
export function isPhoneCorrect(phone: string): boolean {
  return isValidPhoneNumber(phone)
}
