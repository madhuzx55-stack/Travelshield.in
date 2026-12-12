import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'motion/react'
import {
  Activity, AlertTriangle, ArrowRight, BadgeCheck, CalendarRange, CloudSun, Crosshair, Hand, LocateFixed, MapPin, Navigation, Phone, Route,
  ShieldAlert, Siren, Wind,
} from 'lucide-react'
import { toast } from 'sonner'
import { api } from '../lib/api'
import { useAuth, useData, useLiveEvent, useLocationTracker, useTheme } from '../lib/store'
import { ago, circle, cn, fmtDate, fmtDist, photoFor, RISK, TRIP_STATUS, ZONE } from '../lib/utils'
import { Badge, Button, Card, CardHeader, CountUp, EASE, Empty, Skeleton, stagger } from '../components/ui'
import { Donut, Legend2, RiskBadge, RiskFactors, RiskGauge, RiskIcon } from '../components/bits'
import MapView, { esc } from '../components/MapView'
import { useSos } from '../components/Sos'

function WeatherCard({ trip }) {
  const d = trip?.destination
  const wx = useData(d?.lat ? `/weather?lat=${d.lat}&lng=${d.lng}` : null, [d?.lat])
  if (!d?.lat) return null
  const w = wx.data
  return (
    <Card>
      <CardHeader title={`Weather · ${d.name}`} desc="Live forecast with safety advisories" icon={CloudSun} />
      <div className="px-5 pb-5">
        {!w ? <Skeleton className="h-28" /> : (
          <>
            <div className="flex items-end justify-between">
              <div>
                <div className="font-display text-[38px] leading-none font-semibold tnum">{Math.round(w.current.temp)}°</div>
                <div className="mt-1 text-[14px] text-muted">{w.current.text} · feels {Math.round(w.current.feels)}°</div>
              </div>
              <div className="text-right text-[13px] text-muted">
                <div className="flex items-center justify-end gap-1.5"><Wind className="size-3.5" />{Math.round(w.current.wind)} km/h</div>
                <div>Humidity {w.current.humidity}%</div>
              </div>
            </div>
            <div className="mt-4 grid grid-cols-4 gap-2">
              {w.daily.map((x) => (
                <div key={x.date} className="rounded-xl border border-line bg-surface-2 px-2 py-2 text-center">
                  <div className="text-[12px] text-subtle">{new Date(x.date).toLocaleDateString('en-IN', { weekday: 'short' })}</div>
                  <div className="mt-0.5 text-[14px] font-semibold tnum">{Math.round(x.max)}°<span className="font-normal text-subtle">/{Math.round(x.min)}°</span></div>
                  <div className="truncate text-[11.5px] text-muted">{x.rain}% rain</div>
                </div>
              ))}
            </div>
            {w.advisories.length > 0 ? (
              <ul className="mt-3 space-y-1.5">
                {w.advisories.map((a) => <li key={a} className="flex gap-2 rounded-lg bg-warning-soft px-3 py-2 text-[13px]"><AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-warning" />{a}</li>)}
              </ul>
            ) : <div className="mt-3 rounded-lg bg-success-soft px-3 py-2 text-[13px] text-success">No weather advisories for today.</div>}
          </>
        )}
      </div>
    </Card>
  )
}

export default function Overview() {
  const { user, trip, meta } = useAuth()
  const { theme } = useTheme()
  const tracker = useLocationTracker()
  const sos = useSos()
  const { data, loading, reload } = useData('/overview')
  const [picking, setPicking] = useState(false)
  const [busy, setBusy] = useState(false)
  const [fitKey, setFitKey] = useState(0)

  useLiveEvent((ev) => { if (ev === 'incident') reload(true) })
  useEffect(() => { if (tracker.risk) reload(true) }, [tracker.risk]) // eslint-disable-line react-hooks/exhaustive-deps

  const risk = tracker.risk || data?.risk
  const last = user?.lastLocation
  const me = tracker.pos || (last ? { lat: last.latitude, lng: last.longitude, accuracy: last.accuracy, source: 'last' } : null)
  const approx = me && me.source !== 'manual' && me.accuracy > 300 ? me.accuracy : 0

  const shareLive = async () => {
    setBusy(true)
    try {
      const r = await tracker.resumeGps()
      if (r?.risk && !r.stale) toast.success('Live location updated', { description: `${r.risk.zone} · ${RISK[r.risk.level].label} risk` })
      setFitKey((k) => k + 1)
    } finally {
      setBusy(false)
    }
  }

  const onMapClick = async (lat, lng) => {
    if (!picking) return
    try {
      const r = await tracker.setManual(lat, lng)
      toast.success('Position set', { description: `${r.risk.zone} · ${RISK[r.risk.level].label} (${r.risk.score}/100)` })
    } catch (e) {
      console.warn(e.message)
    }
  }

  const checkIn = async () => {
    await api('/me/checkin', { method: 'POST' })
    toast.success('Checked in as safe. The control room has been informed.')
    reload(true)
  }

  const markers = useMemo(() => {
    const out = []
    for (const i of data?.nearbyIncidents || []) {
      out.push({ id: i.id, lat: i.latitude, lon: i.longitude, className: 'ts-inc', html: '!', popup: `<b>${esc(i.typeLabel)}</b><br/><span style="color:var(--fg-muted)">Reported ${esc(ago(i.createdAt))} · ${esc(i.status.toLowerCase())}</span>`, z: 2 })
    }
    for (const z of data?.zones || []) {
      out.push({ id: `zl-${z.id}`, lat: z.lat, lon: z.lng, className: 'ts-dot', style: `background:${ZONE[z.type].hex}`, popup: `<b>${esc(z.name)}</b><br/><span style="color:var(--fg-muted)">${esc(ZONE[z.type].label)} · ${z.radiusM} m radius</span><br/>${esc(z.description || '')}`, z: 1 })
    }
    if (me) out.push({ id: 'me', lat: me.lat, lon: me.lng, className: 'ts-me', popup: `<b>You are here</b><br/>${esc(risk?.zone || '')}`, z: 5 })
    return out
  }, [data, me?.lat, me?.lng, risk?.zone]) // eslint-disable-line react-hooks/exhaustive-deps

  const trail = useMemo(() => {
    const out = data?.trail?.length > 1 ? [{ id: 'trail', coords: data.trail.map((p) => [p.lat, p.lng]), color: '#5cc4ff', width: 3, opacity: 0.85, dash: [1, 1.6] }] : []
    if (approx) out.push({ id: 'accuracy', coords: circle(me.lat, me.lng, approx).map(([x, y]) => [y, x]), color: '#5cc4ff', width: 1.5, opacity: 0.7, dash: [2, 2] })
    return out
  }, [data?.trail, approx, me?.lat, me?.lng]) // eslint-disable-line react-hooks/exhaustive-deps
  const fitPts = useMemo(() => (me ? [[me.lat, me.lng], ...(data?.trail || []).slice(-8).map((p) => [p.lat, p.lng])] : trip?.destination?.lat ? [[trip.destination.lat, trip.destination.lng]] : []), [me?.lat, me?.lng, data?.trail?.length]) // eslint-disable-line react-hooks/exhaustive-deps
  const center = me ? [me.lat, me.lng] : trip?.destination?.lat ? [trip.destination.lat, trip.destination.lng] : [17.385, 78.4867]

  if (loading && !data) {
    return <div className="space-y-5"><Skeleton className="h-56" /><div className="grid grid-cols-2 gap-4 xl:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-32" />)}</div><Skeleton className="h-[460px]" /></div>
  }

  const t = data?.trip || trip
  const dist = data?.riskDistribution || {}
  const distData = Object.entries(RISK).map(([k, v]) => ({ name: v.label, value: dist[k] || 0, color: v.hex }))
  const photo = photoFor(t?.destination?.name || '') || '/img/charminar.jpg'
  const level = risk?.level || 'SAFE'

  return (
    <div className="space-y-5">
      {data?.needsCheckIn && (
        <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} className="flex flex-wrap items-center gap-4 rounded-2xl border border-warning/40 bg-warning-soft px-5 py-4">
          <Hand className="size-6 text-warning" />
          <div className="min-w-0 flex-1">
            <div className="font-semibold">Are you safe?</div>
            <div className="text-[14px] text-muted">We have not detected movement for a while during your active trip.</div>
          </div>
          <Button onClick={checkIn}>I'm safe</Button>
          <Button variant="danger" icon={Siren} onClick={() => sos.open()}>Send SOS</Button>
        </motion.div>
      )}

      {/* hero */}
      <motion.section {...stagger(0)} className="relative overflow-hidden rounded-3xl border border-line bg-surface">
        <div className="grid lg:grid-cols-[1.35fr_1fr]">
          <div className="relative z-10 p-6 sm:p-8">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={tracker.tracking ? 'accent' : 'neutral'} dot>{tracker.tracking ? 'Active safety monitoring' : 'Monitoring paused · no active trip'}</Badge>
              {tracker.pos?.source === 'manual' && <Badge tone="info">Manual position</Badge>}
            </div>
            <h1 className="mt-4 max-w-[640px] font-display text-[30px] leading-[1.12] font-semibold sm:text-[38px]">
              {level === 'HIGH' ? 'You are in a high-risk area. Stay alert.' : level === 'MODERATE' ? 'Stay aware: moderate risk around you.' : 'Your journey is protected by a live safety layer.'}
            </h1>
            <p className="mt-3 max-w-[600px] text-[15.5px] text-muted">
              {last ? <>Last position <span className="font-medium text-fg">{risk?.zone || last.zone}</span>, updated {ago(tracker.pos?.at || last.at)}. </> : 'Share your location to see your live risk level. '}
              Trigger an SOS any time and the control room, your emergency contact and nearby help are alerted.
            </p>
            <div className="mt-6 flex flex-wrap gap-2.5">
              <Button variant="danger" size="lg" icon={Siren} className="sos-ring" onClick={() => sos.open()}>Emergency SOS</Button>
              <Button variant="secondary" size="lg" icon={LocateFixed} loading={busy} onClick={shareLive}>Use my live location</Button>
              <Button variant={picking ? 'soft' : 'ghost'} size="lg" icon={Crosshair} onClick={() => setPicking((p) => !p)}>{picking ? 'Click the map to set position' : 'Set position on map'}</Button>
            </div>
          </div>
          <div className="relative min-h-[220px] overflow-hidden">
            <img src={photo} alt="" className="absolute inset-0 size-full object-cover" />
            <div className="absolute inset-0 bg-gradient-to-r from-surface via-surface/30 to-transparent max-lg:bg-gradient-to-t" />
            <Link to="/app/identity" className="group absolute right-5 bottom-5 left-5 rounded-2xl border border-white/15 bg-black/60 p-4 text-white backdrop-blur-md transition-colors hover:bg-black/70 lg:left-auto lg:w-[300px]">
              <div className="flex items-center justify-between text-[11px] font-semibold tracking-[0.12em] text-white/70 uppercase">Tourist digital ID <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" /></div>
              <div className="mt-1.5 font-mono text-[17px] font-semibold tracking-wide">{user.touristId}</div>
              <div className="mt-2 flex gap-2">
                <span className="inline-flex items-center gap-1 rounded-full bg-[#c8f04a] px-2 py-0.5 text-[11px] font-bold text-black"><BadgeCheck className="size-3" /> VERIFIED</span>
                {t && <span className="rounded-full border border-white/25 px-2 py-0.5 text-[11px] font-medium">{t.tripCode}</span>}
              </div>
            </Link>
          </div>
        </div>
      </motion.section>

      {/* stats */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <motion.div {...stagger(1)}>
          <Card className="h-full p-5">
            <div className="flex items-center justify-between text-[13.5px] font-medium text-muted">Current risk <RiskIcon level={level} className="size-5" /></div>
            <div className="mt-3 font-display text-[30px] leading-none font-semibold" style={{ color: RISK[level].color }}>{RISK[level].label.toUpperCase()}</div>
            <div className="mt-2 truncate text-[13px] text-subtle">{risk ? `${risk.score}/100 · ${risk.zone}` : 'No position yet'}</div>
          </Card>
        </motion.div>
        <motion.div {...stagger(2)}>
          <Card className="h-full p-5">
            <div className="flex items-center justify-between text-[13.5px] font-medium text-muted">Trip status <CalendarRange className="size-5 text-subtle" /></div>
            {t ? (
              <>
                <div className="mt-3 truncate font-display text-[20px] leading-tight font-semibold">{t.title}</div>
                <div className="mt-2 flex flex-wrap items-center gap-2 text-[13px] text-subtle"><Badge tone={TRIP_STATUS[t.status]?.tone}>{TRIP_STATUS[t.status]?.label}</Badge> {fmtDate(t.startDate, { year: undefined })} – {fmtDate(t.endDate, { year: undefined })}</div>
              </>
            ) : (
              <>
                <div className="mt-3 font-display text-[30px] leading-none font-semibold">—</div>
                <Link to="/app/plan" className="mt-2 inline-flex items-center gap-1 text-[13px] font-medium text-accent-soft-fg hover:underline">Plan a safe trip <ArrowRight className="size-3.5" /></Link>
              </>
            )}
          </Card>
        </motion.div>
        <motion.div {...stagger(3)}>
          <Card className="h-full p-5">
            <div className="flex items-center justify-between text-[13.5px] font-medium text-muted">Open incidents <ShieldAlert className={cn('size-5', data?.openIncidents ? 'text-danger' : 'text-subtle')} /></div>
            <div className="mt-3 font-display text-[30px] leading-none font-semibold"><CountUp value={data?.openIncidents || 0} /></div>
            <div className="mt-2 text-[13px] text-subtle">{data?.openIncidents ? 'Requires response' : 'Nothing pending'}</div>
          </Card>
        </motion.div>
        <motion.div {...stagger(4)}>
          <Card className="h-full p-5">
            <div className="flex items-center justify-between text-[13.5px] font-medium text-muted">Location updates <Activity className="size-5 text-subtle" /></div>
            <div className="mt-3 font-display text-[30px] leading-none font-semibold"><CountUp value={data?.locationUpdates || 0} /></div>
            <div className="mt-2 text-[13px] text-subtle">{tracker.gps === 'watching' ? 'GPS streaming live' : 'Recent positions recorded'}</div>
          </Card>
        </motion.div>
      </div>

      {/* map + risk explanation */}
      <div className="grid gap-5 xl:grid-cols-[1.7fr_1fr]">
        <Card className="overflow-hidden">
          <CardHeader title="Live geo-fencing map" desc={picking ? 'Click anywhere on the map to set your position (indoor / demo mode).' : 'Risk zones, your recent path and incidents reported nearby.'} icon={MapPin}
            action={<div className="flex items-center gap-2"><Badge tone={tracker.gps === 'watching' ? 'success' : 'neutral'} dot>{tracker.gps === 'watching' ? 'GPS live' : tracker.pos?.source === 'manual' ? 'Manual' : 'GPS idle'}</Badge><Button size="sm" variant="secondary" icon={Navigation} onClick={() => setFitKey((k) => k + 1)}>Recentre</Button></div>} />
          <div className="relative h-[480px] border-t border-line">
            <MapView theme={theme} center={center} zoom={13} zones={data?.zones || []} markers={markers} lines={trail} fit={fitPts} fitKey={`${fitKey}-${fitPts.length}`} onClick={onMapClick} cursor={picking ? 'crosshair' : ''} />
            <div className="pointer-events-none absolute bottom-3 left-3 flex flex-wrap gap-1.5">
              {Object.entries(ZONE).map(([k, z]) => (
                <span key={k} className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface/90 px-2.5 py-1 text-[11.5px] font-medium backdrop-blur"><span className="size-2 rounded-full" style={{ background: z.hex }} />{z.label}</span>
              ))}
            </div>
          </div>
        </Card>
        <Card>
          <CardHeader title="Why this risk level?" desc="Every factor the risk engine used, and its weight" icon={ShieldAlert} action={risk && <RiskBadge level={risk.level} />} />
          <div className="px-5 pb-5">
            {risk ? (
              <>
                <div className="flex justify-center pt-2"><RiskGauge score={risk.score} level={risk.level} /></div>
                <RiskFactors factors={risk.factors} className="mt-4" />
                <div className="mt-3 text-[12px] text-subtle">Assessed {ago(risk.assessedAt)} · SAFE &lt; 35 · MODERATE 35–64 · HIGH ≥ 65</div>
              </>
            ) : <Empty icon={LocateFixed} title="No position yet" desc="Use your live location or set your position on the map to get a risk assessment." />}
          </div>
        </Card>
      </div>

      {/* lower row */}
      <div className="grid gap-5 lg:grid-cols-2 2xl:grid-cols-[1fr_1fr_1.15fr]">
        <Card>
          <CardHeader title="Risk distribution" desc="Your recorded positions by risk level" icon={Activity} />
          <div className="px-5 pb-5">
            <Donut data={distData} height={200} sub="positions" />
            <div className="mt-3 flex justify-center"><Legend2 data={distData} /></div>
          </div>
        </Card>
        <WeatherCard trip={t} />
        <Card>
          <CardHeader title="Recent alerts" desc="Geo-fence, incident and trip updates" icon={AlertTriangle} action={<Link to="/app/notifications" className="text-[13px] font-medium text-muted hover:text-fg">All</Link>} />
          <ul className="px-2 pb-3">
            {(data?.notifications || []).length === 0 && <li className="px-3 py-8 text-center text-[14px] text-muted">No alerts yet.</li>}
            {(data?.notifications || []).map((n) => (
              <li key={n.id} className="flex gap-3 rounded-xl px-3 py-2.5 hover:bg-surface-hover">
                <span className={cn('mt-1.5 size-2 shrink-0 rounded-full', n.kind === 'incident' ? 'bg-danger' : n.kind === 'geofence' ? 'bg-warning' : 'bg-accent')} />
                <span className="min-w-0">
                  <span className="block truncate text-[14px] font-medium">{n.title}</span>
                  <span className="block truncate text-[13px] text-muted">{n.body}</span>
                </span>
                <span className="ml-auto shrink-0 text-[12px] text-subtle">{ago(n.createdAt)}</span>
              </li>
            ))}
          </ul>
          <div className="grid grid-cols-3 gap-2 border-t border-line p-4">
            {(meta?.emergencyNumbers || []).slice(0, 6).map((n) => (
              <a key={n.number} href={`tel:${n.number}`} className="rounded-xl border border-line bg-surface-2 px-2 py-2 text-center hover:border-line-strong">
                <span className="flex items-center justify-center gap-1 font-display text-[16px] font-semibold"><Phone className="size-3.5 text-danger" />{n.number}</span>
                <span className="block truncate text-[11px] text-muted">{n.label}</span>
              </a>
            ))}
          </div>
        </Card>
      </div>

      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-surface px-5 py-4 text-[14px]">
        <Route className="size-5 text-accent-soft-fg" />
        <span className="flex-1 text-muted">Need a police station, hospital or a safe place nearby? Nearby assistance finds them around you and draws the route.</span>
        <Link to="/app/nearby"><Button variant="secondary" iconRight={ArrowRight}>Find help nearby</Button></Link>
      </div>
    </div>
  )
}
