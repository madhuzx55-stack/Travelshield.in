import { useMemo, useState } from 'react'
import { motion } from 'motion/react'
import { Building2, Bus, Car, Clock, ExternalLink, Footprints, Hospital, LocateFixed, MapPin, Navigation, Phone, Pill, ShieldCheck, Siren } from 'lucide-react'
import { toast } from 'sonner'
import { api } from '../lib/api'
import { useAuth, useData, useLocationTracker, useTheme } from '../lib/store'
import { cn, fmtDist, fmtDur, gmapsDir, gmapsSearch } from '../lib/utils'
import { Badge, Button, Card, Empty, PageHeader, Segmented, Skeleton, stagger } from '../components/ui'
import MapView, { esc } from '../components/MapView'

const CATS = [
  { value: 'police', label: 'Police', icon: Siren, color: '#5cc4ff', term: 'police station' },
  { value: 'hospital', label: 'Hospitals', icon: Hospital, color: '#ff5f5f', term: 'hospital' },
  { value: 'pharmacy', label: 'Pharmacies', icon: Pill, color: '#3fd68a', term: 'pharmacy' },
  { value: 'hotel', label: 'Accommodation', icon: Building2, color: '#f5b83d', term: 'hotels' },
  { value: 'safe', label: 'Safe zones', icon: ShieldCheck, color: '#c8f04a', term: 'tourist police' },
  { value: 'transit', label: 'Transport', icon: Bus, color: '#b4b4b4', term: 'railway station' },
]

export default function Nearby() {
  const { user, trip } = useAuth()
  const { theme } = useTheme()
  const tracker = useLocationTracker()
  const [cat, setCat] = useState('police')
  const [route, setRoute] = useState(null) // {place, data, mode}
  const [routing, setRouting] = useState(null)
  const [fitKey, setFitKey] = useState(0)

  const last = user.lastLocation
  const origin = tracker.pos ? { lat: tracker.pos.lat, lng: tracker.pos.lng, label: 'Your live position' }
    : last ? { lat: last.latitude, lng: last.longitude, label: `Last known position · ${last.zone}` }
      : trip?.destination?.lat ? { lat: trip.destination.lat, lng: trip.destination.lng, label: `Trip destination · ${trip.destination.name}` } : { lat: 17.385, lng: 78.4867, label: 'Hyderabad city centre' }
  const q = `/nearby?lat=${origin.lat.toFixed(5)}&lng=${origin.lng.toFixed(5)}&category=${cat}`
  const res = useData(q, [q])
  const meta = CATS.find((c) => c.value === cat)
  const places = res.data?.places || []

  const go = async (p, mode = 'driving') => {
    setRouting(p.id + mode)
    try {
      const data = await api(`/route?from=${origin.lat},${origin.lng}&to=${p.lat},${p.lng}&mode=${mode}`)
      setRoute({ place: p, data, mode })
      setFitKey((k) => k + 1)
    } catch (e) {
      toast.error(e.message, { action: { label: 'Google Maps', onClick: () => window.open(gmapsDir(p.lat, p.lng), '_blank') } })
    } finally { setRouting(null) }
  }

  const markers = useMemo(() => [
    { id: 'me', lat: origin.lat, lon: origin.lng, className: 'ts-me', popup: `<b>${esc(origin.label)}</b>`, z: 5 },
    ...places.map((p, i) => ({
      id: p.id, lat: p.lat, lon: p.lng, className: 'ts-pin', style: `background:${meta.color};color:#0b0b0b`, html: String(i + 1), z: route?.place.id === p.id ? 4 : 2,
      popup: `<b>${esc(p.name)}</b><br/><span style="color:var(--fg-muted)">${esc(fmtDist(p.distance))}${p.address ? ' · ' + esc(p.address) : ''}</span>`,
    })),
  ], [places, origin.lat, origin.lng, route?.place.id]) // eslint-disable-line react-hooks/exhaustive-deps
  const lines = route ? [{ id: 'route', coords: route.data.coords, color: '#5cc4ff', width: 5, opacity: 0.9 }] : []
  const fit = route ? route.data.coords.filter((_, i) => i % 5 === 0) : [[origin.lat, origin.lng], ...places.slice(0, 6).map((p) => [p.lat, p.lng])]

  return (
    <div>
      <PageHeader eyebrow="Nearby assistance" title="Find help nearby" desc={`Police stations, hospitals, accommodation and safe zones around you, with routes. Searching from: ${origin.label}.`}
        actions={<Button variant="secondary" icon={LocateFixed} onClick={() => tracker.resumeGps().then((r) => { if (r && !r.stale) toast.success('Using your live position') }).catch(() => {})}>Use live location</Button>} />
      <Segmented value={cat} onChange={(v) => { setCat(v); setRoute(null); setFitKey((k) => k + 1) }} options={CATS.map((c) => ({ value: c.value, label: c.label, icon: c.icon }))} className="mb-5" />
      <div className="grid gap-5 xl:grid-cols-[440px_1fr]">
        <Card className="flex max-h-[720px] flex-col overflow-hidden">
          <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
            <div className="font-semibold">{meta.label} <span className="font-normal text-subtle">· {places.length} found</span></div>
            <a href={gmapsSearch(meta.term, origin.lat, origin.lng)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[13px] font-medium text-muted hover:text-fg">Google Maps <ExternalLink className="size-3.5" /></a>
          </div>
          <div className="flex-1 overflow-y-auto">
            {res.loading && <div className="space-y-2 p-4">{[0, 1, 2, 3].map((k) => <Skeleton key={k} className="h-20" />)}</div>}
            {!res.loading && places.length === 0 && (
              <Empty icon={MapPin} title={res.data?.fallback ? 'Live search unavailable' : 'Nothing found nearby'} desc={res.data?.error || 'Try another category or open Google Maps.'}
                action={<a href={gmapsSearch(meta.term, origin.lat, origin.lng)} target="_blank" rel="noreferrer"><Button variant="secondary" icon={ExternalLink}>Search on Google Maps</Button></a>} />
            )}
            {places.map((p, i) => (
              <motion.div key={p.id} {...stagger(i, 0.03)} className={cn('border-b border-line px-5 py-4 transition-colors', route?.place.id === p.id && 'bg-surface-hover')}>
                <div className="flex gap-3">
                  <span className="grid size-8 shrink-0 place-items-center rounded-full text-[13px] font-bold text-[#0b0b0b]" style={{ background: meta.color }}>{i + 1}</span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <div className="text-[14.5px] leading-snug font-semibold">{p.name}</div>
                      <span className="shrink-0 font-mono text-[13px] font-semibold tnum">{fmtDist(p.distance)}</span>
                    </div>
                    {p.address && <div className="mt-0.5 line-clamp-1 text-[13px] text-muted">{p.address}</div>}
                    <div className="mt-1 flex flex-wrap gap-1.5">
                      {p.emergency && <Badge tone="danger">Emergency</Badge>}
                      {p.open && <Badge><Clock className="size-3" /> {p.open.slice(0, 24)}</Badge>}
                      {p.phone && <a href={`tel:${p.phone}`}><Badge tone="info"><Phone className="size-3" /> {p.phone}</Badge></a>}
                    </div>
                    <div className="mt-2.5 flex flex-wrap gap-2">
                      <Button size="xs" icon={Car} loading={routing === p.id + 'driving'} onClick={() => go(p, 'driving')}>Drive</Button>
                      <Button size="xs" variant="secondary" icon={Footprints} loading={routing === p.id + 'foot'} onClick={() => go(p, 'foot')}>Walk</Button>
                      <a href={gmapsDir(p.lat, p.lng)} target="_blank" rel="noreferrer"><Button size="xs" variant="ghost" icon={ExternalLink}>Google Maps</Button></a>
                    </div>
                  </div>
                </div>
              </motion.div>
            ))}
          </div>
          <div className="border-t border-line px-5 py-2.5 text-[11.5px] text-subtle">{res.data?.source === 'OpenStreetMap' ? 'Places © OpenStreetMap contributors' : res.data?.source}</div>
        </Card>
        <div className="space-y-4">
          <Card className="relative h-[560px] overflow-hidden">
            <MapView theme={theme} center={[origin.lat, origin.lng]} zoom={14} markers={markers} lines={lines} fit={fit} fitKey={`${fitKey}-${cat}-${places.length}`} />
            {route && (
              <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="absolute right-3 bottom-3 left-3 flex flex-wrap items-center gap-4 rounded-2xl border border-line bg-surface/95 px-4 py-3 shadow-pop backdrop-blur sm:right-auto">
                <Navigation className="size-5 text-sky" />
                <div>
                  <div className="text-[14px] font-semibold">{route.place.name}</div>
                  <div className="text-[13px] text-muted">{fmtDist(route.data.distance)} · {fmtDur(route.data.duration)} {route.mode === 'foot' ? 'walking' : 'by road'}</div>
                </div>
                <a href={gmapsDir(route.place.lat, route.place.lng)} target="_blank" rel="noreferrer"><Button size="sm" iconRight={ExternalLink}>Navigate</Button></a>
              </motion.div>
            )}
          </Card>
          {route?.data.steps?.length > 0 && (
            <Card className="p-5">
              <div className="mb-2 text-[13px] font-semibold">Turn-by-turn</div>
              <ol className="grid gap-x-6 gap-y-1.5 text-[13.5px] sm:grid-cols-2">
                {route.data.steps.filter((s) => s.distance > 0).slice(0, 12).map((s, i) => (
                  <li key={i} className="flex justify-between gap-3"><span className="capitalize text-muted">{i + 1}. {s.text}</span><span className="shrink-0 font-mono text-subtle">{fmtDist(s.distance)}</span></li>
                ))}
              </ol>
            </Card>
          )}
        </div>
      </div>
    </div>
  )
}
