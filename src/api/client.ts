import type { ApiErrorBody } from '../types/api'

const API_URL = (import.meta.env.VITE_API_URL as string | undefined) ?? 'http://localhost:3000/api'
const TOKEN_KEY = 'driveease-token'

// Makes the full address of a photo. A photo from our database gets the address of the backend.
export function fileUrl(path: string | null): string | null {
  if (!path) return null
  if (path.startsWith('http://') || path.startsWith('https://')) return path

  const serverAddress = new URL(API_URL).origin
  return serverAddress + path
}

export class ApiError extends Error {
  readonly status: number
  readonly details?: Record<string, string>

  constructor(status: number, message: string, details?: Record<string, string>) {
    super(message)
    this.status = status
    this.details = details
  }
}

// Gets the login token from the browser.
export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY)
}

// Saves the login token in the browser, or deletes it.
export function setToken(token: string | null): void {
  if (token) localStorage.setItem(TOKEN_KEY, token)
  else localStorage.removeItem(TOKEN_KEY)
}

type Query = Record<string, string | number | boolean | undefined | null | number[]>

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  body?: unknown
  query?: Query
}

// Makes the full address of a request, with its filters. Empty filters are left out.
function buildUrl(path: string, query?: Query): string {
  const url = new URL(API_URL.replace(/\/$/, '') + path)
  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value === undefined || value === null || value === '') continue
      url.searchParams.set(key, Array.isArray(value) ? value.join(',') : String(value))
    }
  }
  return url.toString()
}

export const DATA_CHANGED = 'driveease-data-changed'

// Sends every request to the backend, with the login token. If the answer is an error, it throws an
// ApiError.
export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, query } = options
  const headers: Record<string, string> = {}
  const token = getToken()
  if (token) headers.Authorization = `Bearer ${token}`

  let payload: BodyInit | undefined
  if (body instanceof FormData) {
    payload = body
  } else if (body !== undefined) {
    headers['Content-Type'] = 'application/json'
    payload = JSON.stringify(body)
  }

  let response: Response
  try {
    response = await fetch(buildUrl(path, query), { method, headers, body: payload })
  } catch {
    throw new ApiError(0, 'Cannot reach the server. Check your connection and try again.')
  }

  if (response.ok && method !== 'GET') window.dispatchEvent(new Event(DATA_CHANGED))
  if (response.status === 204) return undefined as T

  const data = (await response.json().catch(() => null)) as (T & ApiErrorBody) | null
  if (!response.ok) {
    if (response.status === 401) setToken(null)
    throw new ApiError(response.status, data?.error ?? `Request failed (${response.status})`, data?.details)
  }
  return data as T
}

// Downloads a private file, like a document, with the login token.
export async function downloadFile(path: string): Promise<Blob> {
  const response = await fetch(buildUrl(path), {
    headers: { Authorization: `Bearer ${getToken()}` },
  }).catch(() => {
    throw new ApiError(0, 'Cannot reach the server. Check your connection and try again.')
  })

  if (!response.ok) throw new ApiError(response.status, 'This file could not be opened.')
  return response.blob()
}

// Gets the message of an error, to show it to the user.
export function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message
  return 'Something went wrong.'
}
