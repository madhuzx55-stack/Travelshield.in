import { clsx } from 'clsx'

export const cn = (...a) => clsx(...a)

export const initials = (name = '') =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '?'

const toDate = (iso) => (iso ? new Date(iso.length <= 10 ? iso + 'T00:00:00' : iso) : null)

export function ago(iso) {
  const d = toDate(iso)
  if (!d) return ''
  const s = (Date.now() - d.getTime()) / 1000
  if (s < 45) return 'just now'
  if (s < 3600) return `${Math.round(s / 60)} min ago`
  if (s < 86400) return `${Math.round(s / 3600)} h ago`
  if (s < 86400 * 7) return `${Math.round(s / 86400)} d ago`
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
}
export const fmtDate = (iso, opts = {}) => {
  const d = toDate(iso)
  return d ? d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', ...opts }) : '—'
}
export const fmtTime = (iso) => {
  const d = toDate(iso)
  return d ? d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }) : ''
}
export const fmtDateTime = (iso) => `${fmtDate(iso, { year: undefined })}, ${fmtTime(iso)}`
export const fmtDist = (m) => (m == null ? '' : m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(m < 10000 ? 1 : 0)} km`)
export const fmtDur = (s) => (s < 3600 ? `${Math.max(1, Math.round(s / 60))} min` : `${Math.floor(s / 3600)} h ${Math.round((s % 3600) / 60)} min`)
export const coords = (lat, lng) => (lat == null ? '—' : `${Number(lat).toFixed(4)}, ${Number(lng).toFixed(4)}`)

export const RISK = {
  SAFE: { label: 'Safe', tone: 'success', color: 'var(--safe)', hex: '#3fd68a' },
  MODERATE: { label: 'Moderate', tone: 'warning', color: 'var(--moderate)', hex: '#f5b83d' },
  HIGH: { label: 'High', tone: 'danger', color: 'var(--high)', hex: '#ff5f5f' },
}
export const ZONE = {
  RESTRICTED: { label: 'Restricted', tone: 'danger', hex: '#ff3b3b' },
  HIGH: { label: 'High risk', tone: 'danger', hex: '#ff7a45' },
  MODERATE: { label: 'Moderate', tone: 'warning', hex: '#f5b83d' },
  SAFE: { label: 'Safe zone', tone: 'success', hex: '#3fd68a' },
}
export const STATUS = {
  OPEN: { label: 'Open', tone: 'danger' },
  ACKNOWLEDGED: { label: 'Acknowledged', tone: 'warning' },
  IN_PROGRESS: { label: 'In progress', tone: 'info' },
  RESOLVED: { label: 'Resolved', tone: 'success' },
}
export const SEVERITY = {
  CRITICAL: { label: 'Critical', tone: 'danger' },
  HIGH: { label: 'High', tone: 'danger' },
  MEDIUM: { label: 'Medium', tone: 'warning' },
  LOW: { label: 'Low', tone: 'neutral' },
}
export const TRIP_STATUS = {
  ACTIVE: { label: 'Active · tracking on', tone: 'accent' },
  PLANNED: { label: 'Planned', tone: 'info' },
  COMPLETED: { label: 'Completed', tone: 'neutral' },
}

export const DEST_PHOTOS = [
  ['hyderabad', '/img/charminar.jpg'], ['secunderabad', '/img/hussain-sagar.jpg'], ['charminar', '/img/charminar.jpg'], ['golconda', '/img/golconda.jpg'],
  ['goa', '/img/goa.jpg'], ['calangute', '/img/goa.jpg'], ['manali', '/img/manali.jpg'], ['hampi', '/img/hampi.jpg'],
  ['jaipur', '/img/jaipur.jpg'], ['varanasi', '/img/varanasi.jpg'], ['munnar', '/img/munnar.jpg'], ['alleppey', '/img/alleppey.jpg'],
  ['alappuzha', '/img/alleppey.jpg'], ['agra', '/img/taj.jpg'], ['taj', '/img/taj.jpg'],
]
export const photoFor = (name = '') => DEST_PHOTOS.find(([k]) => name.toLowerCase().includes(k))?.[1] || null

/* circle polygon (for geo-fence zones) */
export function circle(lat, lng, radiusM, steps = 64) {
  const out = []
  const dLat = radiusM / 111320
  const dLng = radiusM / (111320 * Math.cos((lat * Math.PI) / 180))
  for (let i = 0; i <= steps; i += 1) {
    const t = (i / steps) * 2 * Math.PI
    out.push([lng + dLng * Math.cos(t), lat + dLat * Math.sin(t)])
  }
  return out
}

export function haversine(lat1, lng1, lat2, lng2) {
  const R = 6371000
  const r = (d) => (d * Math.PI) / 180
  const a = Math.sin(r(lat2 - lat1) / 2) ** 2 + Math.cos(r(lat1)) * Math.cos(r(lat2)) * Math.sin(r(lng2 - lng1) / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(a))
}

export const gmaps = (lat, lng) => `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`
export const gmapsDir = (lat, lng) => `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`
export const gmapsSearch = (term, lat, lng) => `https://www.google.com/maps/search/${encodeURIComponent(term)}/@${lat},${lng},15z`

/* Aadhaar Verhoeff check (same as the server) */
const D = [[0,1,2,3,4,5,6,7,8,9],[1,2,3,4,0,6,7,8,9,5],[2,3,4,0,1,7,8,9,5,6],[3,4,0,1,2,8,9,5,6,7],[4,0,1,2,3,9,5,6,7,8],[5,9,8,7,6,0,4,3,2,1],[6,5,9,8,7,1,0,4,3,2],[7,6,5,9,8,2,1,0,4,3],[8,7,6,5,9,3,2,1,0,4],[9,8,7,6,5,4,3,2,1,0]] // eslint-disable-line
const P = [[0,1,2,3,4,5,6,7,8,9],[1,5,7,6,2,8,3,0,9,4],[5,8,0,3,7,9,6,1,4,2],[8,9,1,6,0,4,3,5,2,7],[9,4,5,3,1,2,6,8,7,0],[4,2,8,6,5,7,3,9,0,1],[2,7,9,3,8,0,6,4,1,5],[7,0,4,6,9,1,3,2,5,8]] // eslint-disable-line
export function aadhaarValid(v) {
  const s = String(v || '').replace(/\D/g, '')
  if (!/^[2-9]\d{11}$/.test(s)) return false
  let c = 0
  s.split('').reverse().map(Number).forEach((d, i) => { c = D[c][P[i % 8][d]] })
  return c === 0
}
