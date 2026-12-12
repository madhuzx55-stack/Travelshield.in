const KEY = 'ts-token'

export const getToken = () => sessionStorage.getItem(KEY) || localStorage.getItem(KEY)
export function setToken(t, remember = true) {
  if (t) {
    sessionStorage.setItem(KEY, t)
    if (remember) localStorage.setItem(KEY, t)
  } else {
    sessionStorage.removeItem(KEY)
    localStorage.removeItem(KEY)
  }
}

export class ApiError extends Error {
  constructor(message, status, data) {
    super(message)
    this.status = status
    this.data = data
  }
}

let onUnauthorized = () => {}
export const setUnauthorizedHandler = (fn) => { onUnauthorized = fn }

export async function api(path, { method = 'GET', body } = {}) {
  const headers = {}
  const t = getToken()
  if (t) headers.Authorization = `Bearer ${t}`
  let payload
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json'
    payload = JSON.stringify(body)
  }
  let res
  try {
    res = await fetch(`/api${path}`, { method, headers, body: payload })
  } catch {
    throw new ApiError('Cannot reach the TravelShield server. Is run.bat still open?', 0)
  }
  const text = await res.text()
  let data = null
  try { data = text ? JSON.parse(text) : null } catch { data = { error: text } }
  if (!res.ok) {
    if (res.status === 401 && t && !path.startsWith('/auth/')) onUnauthorized()
    throw new ApiError(data?.error || `Request failed (${res.status})`, res.status, data)
  }
  return data
}

export const downloadUrl = (path) => `/api${path}${path.includes('?') ? '&' : '?'}token=${encodeURIComponent(getToken() || '')}`
