import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { toast } from 'sonner'
import { api, getToken, setToken, setUnauthorizedHandler } from './api'
import { ago, haversine } from './utils'

/* ---------------- theme ---------------- */
const ThemeCtx = createContext(null)
export function ThemeProvider({ children }) {
  const [theme, setTheme] = useState(() => document.documentElement.dataset.theme || 'dark')
  const toggle = useCallback((e) => {
    const next = theme === 'dark' ? 'light' : 'dark'
    const apply = () => {
      flushSync(() => setTheme(next))
      document.documentElement.dataset.theme = next
      localStorage.setItem('ts-theme', next)
    }
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
    if (!document.startViewTransition || reduce) return apply()
    const x = e?.clientX ?? innerWidth - 40
    const y = e?.clientY ?? 30
    const r = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))
    const vt = document.startViewTransition(apply)
    vt.ready.then(() => {
      document.documentElement.animate(
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${r}px at ${x}px ${y}px)`] },
        { duration: 520, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', pseudoElement: '::view-transition-new(root)' },
      )
    })
  }, [theme])
  return <ThemeCtx.Provider value={{ theme, toggle }}>{children}</ThemeCtx.Provider>
}
export const useTheme = () => useContext(ThemeCtx)

/* ---------------- auth ---------------- */
const AuthCtx = createContext(null)
export function AuthProvider({ children }) {
  const [state, setState] = useState({ loading: !!getToken(), me: null })
  const [meta, setMeta] = useState(null)

  const refresh = useCallback(async () => {
    if (!getToken()) return setState({ loading: false, me: null })
    try {
      const me = await api('/me')
      setState({ loading: false, me })
      return me
    } catch {
      setToken(null)
      setState({ loading: false, me: null })
    }
  }, [])

  useEffect(() => {
    refresh()
    api('/meta').then(setMeta).catch(() => {})
    setUnauthorizedHandler(() => {
      setToken(null)
      setState({ loading: false, me: null })
      toast.error('Your session ended. Please sign in again.')
    })
  }, [refresh])

  const signIn = useCallback(async (res) => {
    setToken(res.token)
    setState({ loading: false, me: { user: res.user, trip: null } })
    try { setState({ loading: false, me: await api('/me') }) } catch { /* keep basic */ }
  }, [])

  const signOut = useCallback(async () => {
    try { await api('/auth/logout', { method: 'POST' }) } catch { /* ignore */ }
    setToken(null)
    setState({ loading: false, me: null })
  }, [])

  const setUser = useCallback((user) => setState((s) => ({ ...s, me: { ...s.me, user: { ...s.me?.user, ...user } } })), [])

  const value = useMemo(() => ({ ...state, user: state.me?.user, trip: state.me?.trip, meta, refresh, signIn, signOut, setUser }), [state, meta, refresh, signIn, signOut, setUser])
  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>
}
export const useAuth = () => useContext(AuthCtx)

/* ---------------- data hook ---------------- */
export function useData(path, deps = []) {
  const [state, setState] = useState({ data: null, loading: true, error: null })
  const load = useCallback(async (silent) => {
    if (!path) return
    if (!silent) setState((s) => ({ ...s, loading: !s.data }))
    try {
      const data = await api(path)
      setState({ data, loading: false, error: null })
    } catch (e) {
      setState((s) => ({ data: s.data, loading: false, error: e }))
    }
  }, [path]) // eslint-disable-line
  useEffect(() => { load() }, [load, ...deps]) // eslint-disable-line
  return { ...state, reload: load, setData: (fn) => setState((s) => ({ ...s, data: typeof fn === 'function' ? fn(s.data) : fn })) }
}

/* ---------------- live: SSE stream + notifications ---------------- */
const LiveCtx = createContext(null)
const KIND_TOAST = { incident: 'error', geofence: 'warning', inactivity: 'warning', checkin: 'warning', advisory: 'info', message: 'info' }

export function LiveProvider({ children }) {
  const { user } = useAuth()
  const [connected, setConnected] = useState(false)
  const [notifs, setNotifs] = useState([])
  const listeners = useRef(new Set())

  const loadNotifs = useCallback(() => api('/notifications').then(setNotifs).catch(() => {}), [])

  useEffect(() => {
    if (!user) return undefined
    loadNotifs()
    let es
    let retry
    const open = () => {
      es = new EventSource(`/api/stream?token=${encodeURIComponent(getToken() || '')}`)
      es.addEventListener('hello', () => setConnected(true))
      es.addEventListener('notification', (e) => {
        const n = JSON.parse(e.data)
        setNotifs((list) => [n, ...list.filter((x) => x.id !== n.id)].slice(0, 80))
        const kind = KIND_TOAST[n.kind]
        const fn = kind === 'error' ? toast.error : kind === 'warning' ? toast.warning : kind === 'info' ? toast.info : toast.success
        fn(n.title, { description: n.body })
      })
      for (const ev of ['incident', 'location']) {
        es.addEventListener(ev, (e) => {
          const data = JSON.parse(e.data)
          listeners.current.forEach((fn) => fn(ev, data))
        })
      }
      es.onerror = () => {
        setConnected(false)
        es.close()
        retry = setTimeout(open, 4000)
      }
    }
    open()
    return () => { clearTimeout(retry); es?.close(); setConnected(false) }
  }, [user?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  const subscribe = useCallback((fn) => {
    listeners.current.add(fn)
    return () => listeners.current.delete(fn)
  }, [])

  const markRead = useCallback(async (ids) => {
    setNotifs((list) => list.map((n) => (!ids || ids.includes(n.id) ? { ...n, read: true } : n)))
    try { await api('/notifications/read', { method: 'POST', body: { ids } }) } catch { /* ignore */ }
  }, [])

  const unread = notifs.filter((n) => !n.read).length
  const value = useMemo(() => ({ connected, notifs, unread, markRead, subscribe, reload: loadNotifs }), [connected, notifs, unread, markRead, subscribe, loadNotifs])
  return <LiveCtx.Provider value={value}>{children}</LiveCtx.Provider>
}
export const useLive = () => useContext(LiveCtx)

/* listen for live server events (incident / location) */
export function useLiveEvent(fn) {
  const { subscribe } = useLive()
  const ref = useRef(fn)
  useEffect(() => { ref.current = fn })
  useEffect(() => subscribe((ev, data) => ref.current(ev, data)), [subscribe])
}

/* ---------------- location tracking ---------------- */
const LocCtx = createContext(null)
export function LocationProvider({ children }) {
  const { user, trip, setUser } = useAuth()
  const [pos, setPos] = useState(null) // {lat, lng, accuracy, source, at}
  const [risk, setRisk] = useState(null)
  const [gps, setGps] = useState('idle') // idle | watching | denied | unavailable
  const lastSent = useRef(null)
  const watch = useRef(null)
  const [perm, setPerm] = useState(null)

  useEffect(() => {
    let status = null
    navigator.permissions?.query({ name: 'geolocation' }).then((st) => {
      status = st
      setPerm(st.state)
      st.onchange = () => {
        setPerm(st.state)
        if (st.state === 'granted') setGps((g) => (g === 'denied' ? 'idle' : g))
      }
    }).catch(() => setPerm('prompt'))
    if (!navigator.permissions) setPerm('prompt')
    return () => { if (status) status.onchange = null }
  }, [])

  const send = useCallback(async (lat, lng, accuracy = null, source = 'gps', { quiet = false } = {}) => {
    const res = await api('/locations', { method: 'POST', body: { lat, lng, accuracy, source } })
    lastSent.current = { lat, lng, t: Date.now() }
    setPos({ lat, lng, accuracy, source, at: new Date().toISOString() })
    setRisk(res.risk)
    setUser({ lastLocation: { latitude: lat, longitude: lng, level: res.risk.level, zone: res.risk.zone, at: new Date().toISOString() } })
    if (!quiet) {
      for (const ev of res.events || []) {
        if (ev.kind === 'enter') toast.warning(`Entered ${ev.zone}`, { description: `${ev.type.toLowerCase()} zone · risk ${res.risk.score}/100` })
        if (ev.kind === 'exit') toast.success(`Left ${ev.zone}`)
        if (ev.kind === 'incident') toast.error(`Restricted zone breach logged (${ev.code})`, { description: 'The control room has been alerted automatically.' })
      }
    }
    return res
  }, [setUser])

  /* one-shot location fix. Never shows an error: if the browser cannot give a fresh fix,
     the last known position is used silently (returned with stale: true). */
  const locate = useCallback(async () => {
    let fix = null
    if (navigator.geolocation) {
      const once = (opts) => new Promise((res, rej) => navigator.geolocation.getCurrentPosition(res, rej, opts))
      for (const opts of [{ enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }, { enableHighAccuracy: false, timeout: 10000, maximumAge: 600000 }, { enableHighAccuracy: false, timeout: 4000, maximumAge: 86400000 }]) {
        try { fix = await once(opts); break } catch (err) { if (err.code === 1) break }
      }
    }
    if (fix) {
      setGps('watching')
      return send(fix.coords.latitude, fix.coords.longitude, Math.round(fix.coords.accuracy), 'gps')
    }
    setGps('idle')
    const ll = user?.lastLocation
    if (!ll) return null
    setPos({ lat: ll.latitude, lng: ll.longitude, accuracy: ll.accuracy, source: 'last', at: ll.at })
    try {
      const r = await api(`/risk?lat=${ll.latitude}&lng=${ll.longitude}`)
      setRisk(r)
      return { risk: r, events: [], stale: true }
    } catch {
      return { risk: null, events: [], stale: true }
    }
  }, [send, user?.lastLocation]) // eslint-disable-line react-hooks/exhaustive-deps

  /* fetch the live location automatically: on load and whenever the tab comes back into view */
  const lastAuto = useRef(0)
  useEffect(() => {
    if (!user || user.role !== 'tourist' || user.trackingEnabled === false || !perm || perm === 'denied') return undefined
    const run = () => {
      if (document.visibilityState !== 'visible' || Date.now() - lastAuto.current < 60000) return
      if (lastSent.current?.source === 'manual') return
      lastAuto.current = Date.now()
      locate().catch(() => {})
    }
    run()
    document.addEventListener('visibilitychange', run)
    return () => document.removeEventListener('visibilitychange', run)
  }, [user?.id, user?.role, user?.trackingEnabled, perm]) // eslint-disable-line react-hooks/exhaustive-deps

  /* continuous tracking while a trip is active */
  const tracking = !!user && user.role === 'tourist' && user.trackingEnabled !== false && trip?.status === 'ACTIVE'
  useEffect(() => {
    if (!tracking || !navigator.geolocation || perm !== 'granted') return undefined
    watch.current = navigator.geolocation.watchPosition(
      (p) => {
        setGps('watching')
        const { latitude: lat, longitude: lng, accuracy } = p.coords
        const last = lastSent.current
        if (last && last.source === 'manual') return
        if (last && Date.now() - last.t < 60000 && haversine(last.lat, last.lng, lat, lng) < 50) return
        send(lat, lng, Math.round(accuracy), 'gps', { quiet: false }).catch(() => {})
      },
      (err) => setGps(err.code === 1 ? 'denied' : 'unavailable'),
      { enableHighAccuracy: true, maximumAge: 20000, timeout: 30000 },
    )
    return () => { if (watch.current != null) navigator.geolocation.clearWatch(watch.current) }
  }, [tracking, send, perm])

  /* manual position (demo / indoor): pause GPS overriding it */
  const setManual = useCallback(async (lat, lng) => {
    const res = await send(lat, lng, 10, 'manual')
    lastSent.current = { lat, lng, t: Date.now(), source: 'manual' }
    return res
  }, [send])
  const resumeGps = useCallback(() => { lastSent.current = null; return locate() }, [locate])

  const value = useMemo(() => ({ pos, risk, setRisk, gps, tracking, send, locate, setManual, resumeGps }), [pos, risk, gps, tracking, send, locate, setManual, resumeGps])
  return <LocCtx.Provider value={value}>{children}</LocCtx.Provider>
}
export const useLocationTracker = () => useContext(LocCtx)
