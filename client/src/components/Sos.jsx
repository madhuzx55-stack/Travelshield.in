import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { useNavigate } from 'react-router-dom'
import { Check, MapPin, Phone, Radio, Send, ShieldAlert, Siren, UserRound, X } from 'lucide-react'
import { api } from '../lib/api'
import { useAuth, useLocationTracker } from '../lib/store'
import { cn, coords, fmtDist } from '../lib/utils'
import { Button, Chips, EASE, Spinner, Textarea } from './ui'

const SosCtx = createContext(null)
export const useSos = () => useContext(SosCtx)

const TYPES = [
  { value: 'SOS', label: 'General SOS' }, { value: 'MEDICAL', label: 'Medical' }, { value: 'ACCIDENT', label: 'Accident' },
  { value: 'HARASSMENT', label: 'Harassment / threat' }, { value: 'THEFT', label: 'Theft' }, { value: 'LOST', label: 'Lost' },
]

export function SosProvider({ children }) {
  const [state, setState] = useState(null) // { type }
  const open = useCallback((type = 'SOS') => setState({ type }), [])
  return (
    <SosCtx.Provider value={{ open }}>
      {children}
      <AnimatePresence>{state && <SosFlow initialType={state.type} onClose={() => setState(null)} />}</AnimatePresence>
    </SosCtx.Provider>
  )
}

function SosFlow({ initialType, onClose }) {
  const { meta, user } = useAuth()
  const tracker = useLocationTracker()
  const nav = useNavigate()
  const total = Math.max(0, meta?.sosCountdownSeconds ?? 5)
  const [left, setLeft] = useState(total)
  const [phase, setPhase] = useState('countdown') // countdown | sending | sent | error
  const [type, setType] = useState(initialType)
  const [message, setMessage] = useState('')
  const [steps, setSteps] = useState([])
  const [incident, setIncident] = useState(null)
  const [error, setError] = useState('')
  const fired = useRef(false)

  const fire = useCallback(async () => {
    if (fired.current) return
    fired.current = true
    setPhase('sending')
    const add = (s) => setSteps((list) => [...list, s])
    let loc = tracker.pos && Date.now() - new Date(tracker.pos.at).getTime() < 5 * 60000 ? tracker.pos : null
    if (!loc) {
      try {
        await Promise.race([tracker.locate(), new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 6000))])
      } catch { /* fall back below */ }
    }
    loc = loc || (tracker.pos ? tracker.pos : null)
    const ll = user?.lastLocation
    if (!loc && ll) loc = { lat: ll.latitude, lng: ll.longitude, accuracy: ll.accuracy, source: 'last', at: ll.at }
    add({
      icon: MapPin,
      title: !loc ? 'Location not shared yet' : 'Location captured',
      detail: !loc ? 'Sent without GPS. Share your location from the Overview page.' : `${coords(loc.lat, loc.lng)}${loc.accuracy ? ` · ±${loc.accuracy} m` : ''}`,
      ok: !!loc,
    })
    try {
      const inc = await api('/incidents', { method: 'POST', body: { type, message, source: 'sos', lat: loc?.lat, lng: loc?.lng, accuracy: loc?.accuracy, locationSource: loc?.source } })
      setIncident(inc)
      add({ icon: ShieldAlert, title: `Incident ${inc.code} logged`, detail: `${inc.typeLabel} · severity ${inc.severity.toLowerCase()}${inc.zone && inc.zone !== 'No risk zone' ? ` · ${inc.zone}` : ''}`, ok: true })
      for (const n of inc.notified) {
        add({
          icon: n.channel === 'sms' ? UserRound : Radio,
          title: n.channel === 'sms' ? `${n.label}: ${n.status === 'sent' ? 'SMS sent' : n.status === 'demo' ? 'alert queued (demo SMS)' : 'SMS failed'}` : `${n.label} alerted`,
          detail: n.channel === 'sms' ? n.to : 'Live alert pushed to the control room',
          ok: n.status !== 'failed',
        })
      }
      if (loc) {
        try {
          const r = await api(`/nearby?lat=${loc.lat}&lng=${loc.lng}&category=police`)
          const p = r.places?.[0]
          if (p) add({ icon: Siren, title: `Nearest police: ${p.name}`, detail: `${fmtDist(p.distance)} away${p.phone ? ` · ${p.phone}` : ''}`, ok: true, place: p })
        } catch { /* optional */ }
      }
      setPhase('sent')
    } catch (e) {
      setError(e.message)
      setPhase('error')
    }
  }, [tracker, type, message])

  useEffect(() => {
    if (phase !== 'countdown') return undefined
    if (left <= 0) { fire(); return undefined }
    const t = setTimeout(() => setLeft((l) => l - 1), 1000)
    return () => clearTimeout(t)
  }, [left, phase, fire])

  const R = 74
  const C = 2 * Math.PI * R
  return (
    <div className="fixed inset-0 z-[70] grid place-items-center p-4">
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute inset-0 bg-black/70 backdrop-blur-[3px]" onClick={phase === 'countdown' ? onClose : undefined} />
      <motion.div initial={{ opacity: 0, scale: 0.95, y: 10 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.97 }} transition={{ type: 'spring', stiffness: 420, damping: 34 }}
        className="relative max-h-[94vh] w-full max-w-[560px] overflow-y-auto rounded-3xl border border-line bg-surface shadow-pop">
        <button onClick={onClose} aria-label="Close" className="absolute top-4 right-4 grid size-9 place-items-center rounded-lg text-muted hover:bg-surface-hover hover:text-fg"><X className="size-5" /></button>

        {phase === 'countdown' && (
          <div className="px-6 pt-8 pb-6 sm:px-8">
            <div className="text-center">
              <div className="text-[12px] font-semibold tracking-[0.12em] text-danger uppercase">Emergency SOS</div>
              <h2 className="mt-1 font-display text-[24px] font-semibold">Sending alert in {left}s</h2>
              <p className="mt-1 text-[14px] text-muted">Your live location goes to the control room and your emergency contact.</p>
            </div>
            <div className="relative mx-auto my-6 grid size-[180px] place-items-center">
              <svg width="180" height="180" className="absolute -rotate-90">
                <circle cx="90" cy="90" r={R} stroke="var(--border)" strokeWidth="10" fill="none" />
                <motion.circle cx="90" cy="90" r={R} stroke="var(--danger)" strokeWidth="10" fill="none" strokeLinecap="round" strokeDasharray={C}
                  initial={{ strokeDashoffset: 0 }} animate={{ strokeDashoffset: C * (1 - (total ? left / total : 0)) }} transition={{ duration: 0.9, ease: 'linear' }} />
              </svg>
              <button onClick={fire} className="sos-ring grid size-[124px] place-items-center rounded-full bg-danger text-white shadow-pop">
                <span className="text-center">
                  <Siren className="mx-auto size-8" />
                  <span className="mt-1 block text-[13px] font-semibold">Send now</span>
                </span>
              </button>
            </div>
            <div className="space-y-3">
              <Chips single options={TYPES} value={type} onChange={setType} />
              <Textarea value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Optional: what is happening? (e.g. being followed, injured, lost)" className="min-h-16" />
            </div>
            <Button variant="secondary" size="lg" className="mt-5 w-full" onClick={onClose}>Cancel, I'm safe</Button>
          </div>
        )}

        {phase !== 'countdown' && (
          <div className="px-6 pt-8 pb-6 sm:px-8">
            <div className="flex items-center gap-3">
              <span className={cn('grid size-12 place-items-center rounded-2xl', phase === 'error' ? 'bg-danger-soft text-danger' : phase === 'sent' ? 'bg-success-soft text-success' : 'bg-danger-soft text-danger')}>
                {phase === 'sending' ? <Spinner className="size-6" /> : phase === 'sent' ? <Check className="size-6" strokeWidth={2.6} /> : <X className="size-6" />}
              </span>
              <div>
                <h2 className="font-display text-[22px] font-semibold">{phase === 'sending' ? 'Dispatching alert…' : phase === 'sent' ? 'Help is on the way' : 'Alert could not be sent'}</h2>
                <p className="text-[14px] text-muted">{phase === 'sent' ? 'Stay where you are if it is safe. Keep your phone on.' : phase === 'error' ? error : 'Capturing your location and alerting responders.'}</p>
              </div>
            </div>
            <ol className="relative mt-6 space-y-1 before:absolute before:top-2 before:bottom-2 before:left-[17px] before:w-px before:bg-line">
              {steps.map((s, i) => (
                <motion.li key={i} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, ease: EASE }} className="relative flex gap-3 py-2">
                  <span className={cn('relative grid size-9 shrink-0 place-items-center rounded-full border', s.ok ? 'border-success/40 bg-success-soft text-success' : 'border-warning/40 bg-warning-soft text-warning')}>
                    <s.icon className="size-4" strokeWidth={2} />
                  </span>
                  <span className="min-w-0 pt-1">
                    <span className="block text-[14.5px] font-semibold">{s.title}</span>
                    <span className="block text-[13px] break-words text-muted">{s.detail}</span>
                  </span>
                </motion.li>
              ))}
              {phase === 'sending' && <li className="flex items-center gap-3 py-2 pl-2 text-[13.5px] text-muted"><Spinner className="size-4" /> Working…</li>}
            </ol>
            <div className="mt-5 grid grid-cols-3 gap-2">
              {(meta?.emergencyNumbers || []).slice(0, 3).map((n) => (
                <a key={n.number} href={`tel:${n.number}`} className="flex flex-col items-center rounded-xl border border-line bg-surface-2 px-2 py-2.5 text-center hover:border-line-strong">
                  <span className="flex items-center gap-1.5 font-display text-[18px] font-semibold"><Phone className="size-4 text-danger" />{n.number}</span>
                  <span className="text-[11.5px] text-muted">{n.label}</span>
                </a>
              ))}
            </div>
            <div className="mt-4 flex flex-wrap justify-end gap-2">
              {phase === 'error' && <Button variant="danger" icon={Send} onClick={() => { fired.current = false; setSteps([]); fire() }}>Try again</Button>}
              {incident && <Button variant="secondary" onClick={() => { onClose(); nav('/app/incidents') }}>Open Incident Center</Button>}
              <Button variant="dark" onClick={onClose}>Close</Button>
            </div>
          </div>
        )}
      </motion.div>
    </div>
  )
}
