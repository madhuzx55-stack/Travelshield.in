import { useEffect, useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { BedDouble, CalendarDays, Check, Copy, Flag, Globe, IdCard, LogIn, MapPin, Phone, Play, Plus, Search, ShieldCheck, Square, UserRound, Users } from 'lucide-react'
import { toast } from 'sonner'
import { api } from '../lib/api'
import { useAuth, useData } from '../lib/store'
import { fmtDate, haversine, photoFor, TRIP_STATUS, ZONE } from '../lib/utils'
import { Avatar, Badge, Button, Card, CardHeader, Empty, Field, Input, PageHeader, Select, Skeleton, stagger, Textarea, useDebounced } from '../components/ui'

const today = () => new Date().toISOString().slice(0, 10)
const plus = (d) => new Date(Date.now() + d * 86400000).toISOString().slice(0, 10)

function DestinationSearch({ value, onPick }) {
  const [q, setQ] = useState(value?.name || '')
  const [open, setOpen] = useState(false)
  const dq = useDebounced(q, 450)
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(false)
  useEffect(() => {
    if (!open || dq.trim().length < 3) { setRows([]); return }
    let live = true
    setLoading(true)
    api(`/geocode?q=${encodeURIComponent(dq)}`).then((r) => { if (live) setRows(r) }).catch(() => { if (live) setRows([]) }).finally(() => live && setLoading(false))
    return () => { live = false }
  }, [dq, open])
  return (
    <div className="relative">
      <Input icon={Search} value={q} onChange={(e) => { setQ(e.target.value); setOpen(true) }} onFocus={() => setOpen(true)} placeholder="Search a city or place, e.g. Hampi" />
      <AnimatePresence>
        {open && (rows.length > 0 || loading) && (
          <motion.ul initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="absolute top-12 right-0 left-0 z-30 max-h-72 overflow-y-auto rounded-xl border border-line bg-surface p-1 shadow-pop">
            {loading && <li className="px-3 py-2.5 text-[13.5px] text-muted">Searching OpenStreetMap…</li>}
            {rows.map((r) => (
              <li key={`${r.lat},${r.lng}`}>
                <button type="button" onClick={() => { onPick(r); setQ(r.name); setOpen(false) }} className="flex w-full items-start gap-2.5 rounded-lg px-3 py-2 text-left hover:bg-surface-hover">
                  <MapPin className="mt-0.5 size-4 shrink-0 text-subtle" />
                  <span className="min-w-0"><span className="block text-[14px] font-medium">{r.name}</span><span className="block truncate text-[12.5px] text-muted">{r.label}</span></span>
                </button>
              </li>
            ))}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  )
}

function DestinationPreview({ dest, zones }) {
  const info = useData(dest ? `/place?name=${encodeURIComponent(dest.name)}` : null, [dest?.name])
  const wx = useData(dest?.lat ? `/weather?lat=${dest.lat}&lng=${dest.lng}` : null, [dest?.lat])
  const near = useMemo(() => (dest?.lat ? zones.filter((z) => haversine(dest.lat, dest.lng, z.lat, z.lng) < 40000) : []), [dest, zones])
  if (!dest) {
    return (
      <Card className="relative h-full min-h-[420px] overflow-hidden">
        <img src="/img/hampi.jpg" alt="" className="absolute inset-0 size-full object-cover opacity-90" />
        <div className="absolute inset-0 bg-gradient-to-t from-surface via-surface/40 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 p-6">
          <div className="font-display text-[22px] font-semibold">Pick a destination</div>
          <p className="mt-1 text-[14.5px] text-muted">You will see its weather, known risk zones and a safety checklist before you go.</p>
        </div>
      </Card>
    )
  }
  const photo = photoFor(dest.name) || info.data?.image
  const counts = Object.keys(ZONE).map((k) => [k, near.filter((z) => z.type === k).length])
  return (
    <Card className="h-full overflow-hidden">
      <div className="relative h-56 bg-surface-2">
        {photo ? <img src={photo} alt={dest.name} className="absolute inset-0 size-full object-cover" /> : <Skeleton className="absolute inset-0 rounded-none" />}
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent p-5 pt-16 text-white">
          <div className="font-display text-[24px] font-semibold">{dest.name}</div>
          <div className="truncate text-[13px] text-white/75">{dest.label}</div>
        </div>
      </div>
      <div className="space-y-4 p-5">
        {info.data?.extract && <p className="line-clamp-4 text-[14px] text-muted">{info.data.extract}</p>}
        <div className="grid grid-cols-4 gap-2">
          {counts.map(([k, n]) => (
            <div key={k} className="rounded-xl border border-line bg-surface-2 p-2.5 text-center">
              <div className="font-display text-[20px] font-semibold tnum" style={{ color: n ? ZONE[k].hex : undefined }}>{n}</div>
              <div className="text-[11.5px] text-muted">{ZONE[k].label}</div>
            </div>
          ))}
        </div>
        {near.filter((z) => z.type !== 'SAFE').slice(0, 4).map((z) => (
          <div key={z.id} className="flex gap-2.5 rounded-xl border border-line px-3 py-2.5">
            <span className="mt-1.5 size-2 shrink-0 rounded-full" style={{ background: ZONE[z.type].hex }} />
            <div className="min-w-0"><div className="text-[13.5px] font-semibold">{z.name}</div><div className="text-[12.5px] text-muted">{z.description}</div></div>
          </div>
        ))}
        {wx.data && (
          <div className="rounded-xl border border-line bg-surface-2 px-3.5 py-3 text-[13.5px]">
            <span className="font-semibold">{Math.round(wx.data.current.temp)}° · {wx.data.current.text}</span>
            <span className="text-muted"> · next 4 days {Math.round(Math.min(...wx.data.daily.map((d) => d.min)))}–{Math.round(Math.max(...wx.data.daily.map((d) => d.max)))}°</span>
            {wx.data.advisories[0] && <div className="mt-1 text-warning">{wx.data.advisories[0]}</div>}
          </div>
        )}
        <div>
          <div className="mb-2 text-[13px] font-semibold">Before you go</div>
          <ul className="grid gap-1.5 text-[13.5px] text-muted sm:grid-cols-2">
            {['Share your Trip ID with family', 'Save local emergency numbers', 'Keep a copy of your ID offline', 'Enable location while travelling'].map((x) => (
              <li key={x} className="flex items-center gap-2"><Check className="size-3.5 text-success" />{x}</li>
            ))}
          </ul>
        </div>
      </div>
    </Card>
  )
}

function TripCard({ trip, me, onChange, i }) {
  const [busy, setBusy] = useState(false)
  const photo = photoFor(trip.destination?.name || '')
  const organiser = trip.adminId === me.id
  const set = async (status) => {
    setBusy(true)
    try {
      onChange(await api(`/trips/${trip.id}`, { method: 'PATCH', body: { status } }))
      toast.success(status === 'ACTIVE' ? 'Safety tracking started' : status === 'COMPLETED' ? 'Trip completed' : 'Trip updated')
    } catch (e) { toast.error(e.message) } finally { setBusy(false) }
  }
  const copy = () => { navigator.clipboard?.writeText(trip.tripCode); toast.success(`Trip ID ${trip.tripCode} copied`) }
  return (
    <motion.div {...stagger(i)}>
      <Card className="group grid overflow-hidden sm:grid-cols-[220px_1fr]">
        <div className="relative h-40 overflow-hidden bg-surface-2 sm:h-full">
          {photo && <img src={photo} alt="" loading="lazy" className="absolute inset-0 size-full object-cover transition-transform duration-700 group-hover:scale-[1.04]" />}
        </div>
        <div className="p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2"><h3 className="font-display text-[18px] font-semibold">{trip.title}</h3><Badge tone={TRIP_STATUS[trip.status]?.tone}>{TRIP_STATUS[trip.status]?.label}</Badge></div>
              <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13.5px] text-muted">
                <span className="inline-flex items-center gap-1.5"><MapPin className="size-3.5" />{trip.destination?.name}</span>
                <span className="inline-flex items-center gap-1.5"><CalendarDays className="size-3.5" />{fmtDate(trip.startDate, { year: undefined })} – {fmtDate(trip.endDate)}</span>
                {trip.accommodation && <span className="inline-flex items-center gap-1.5"><BedDouble className="size-3.5" />{trip.accommodation}</span>}
              </div>
            </div>
            <button onClick={copy} className="inline-flex h-9 items-center gap-2 rounded-xl border border-dashed border-line-strong px-3 font-mono text-[14px] font-semibold hover:border-accent"><Copy className="size-3.5 text-subtle" />{trip.tripCode}</button>
          </div>
          {trip.description && <p className="mt-2 line-clamp-2 text-[13.5px] text-muted">{trip.description}</p>}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <div className="flex -space-x-2">{trip.members.map((m) => <Avatar key={m.id} name={m.fullName} size={30} className="ring-2 ring-surface" />)}</div>
              <span className="text-[13px] text-muted">{trip.members.map((m) => m.fullName.split(' ')[0] + (m.isOrganiser ? ' (organiser)' : '')).join(', ')}</span>
            </div>
            {organiser && (
              <div className="flex gap-2">
                {trip.status === 'PLANNED' && <Button size="sm" icon={Play} loading={busy} onClick={() => set('ACTIVE')}>Start safety tracking</Button>}
                {trip.status === 'ACTIVE' && <Button size="sm" variant="secondary" icon={Square} loading={busy} onClick={() => set('COMPLETED')}>Complete trip</Button>}
              </div>
            )}
          </div>
          {trip.emergencyContact?.phone && <div className="mt-3 text-[12.5px] text-subtle">Emergency contact: {trip.emergencyContact.name} {trip.emergencyContact.relation && `(${trip.emergencyContact.relation})`} · {trip.emergencyContact.phone}</div>}
        </div>
      </Card>
    </motion.div>
  )
}

export default function PlanTrip() {
  const { user, refresh } = useAuth()
  const trips = useData('/trips')
  const zones = useData('/zones')
  const ec = user.emergencyContact || {}
  const [dest, setDest] = useState(null)
  const [form, setForm] = useState({
    title: '', startDate: today(), endDate: plus(3), travellers: 1, purpose: 'Leisure', accommodation: '', description: '',
    nationality: user.nationality || 'Indian', idType: user.idType || 'Aadhaar', idRef: user.idRef || '',
    ecName: ec.name || '', ecPhone: ec.phone || '', ecRelation: ec.relation || '',
  })
  const [busy, setBusy] = useState(false)
  const [code, setCode] = useState('')
  const [joining, setJoining] = useState(false)
  const up = (k) => (e) => setForm({ ...form, [k]: e.target.value })

  const submit = async (e) => {
    e.preventDefault()
    if (!dest) return toast.error('Choose a destination from the search results.')
    setBusy(true)
    try {
      const t = await api('/trips', {
        method: 'POST',
        body: {
          title: form.title || `${dest.name} trip`, destination: dest, startDate: form.startDate, endDate: form.endDate, travellers: form.travellers,
          purpose: form.purpose, accommodation: form.accommodation, description: form.description, nationality: form.nationality, idType: form.idType, idRef: form.idRef,
          emergencyContact: { name: form.ecName, phone: form.ecPhone, relation: form.ecRelation },
        },
      })
      toast.success(`Trip ${t.tripCode} created`, { description: t.status === 'ACTIVE' ? 'Safety tracking is active now.' : `Tracking starts on ${fmtDate(t.startDate)}.` })
      trips.setData((list) => [t, ...(list || [])])
      setDest(null)
      refresh()
    } catch (err) { toast.error(err.message) } finally { setBusy(false) }
  }

  const join = async (e) => {
    e.preventDefault()
    setJoining(true)
    try {
      const t = await api('/trips/join', { method: 'POST', body: { code } })
      toast.success(`Joined ${t.title}`)
      trips.setData((list) => [t, ...(list || [])])
      setCode('')
      refresh()
    } catch (err) { toast.error(err.message) } finally { setJoining(false) }
  }

  return (
    <div>
      <PageHeader eyebrow="Plan safe trip" title="Plan a safe trip" desc="Register your destination, dates, ID reference and emergency contact. Safety tracking switches on automatically while the trip is active." />
      <div className="grid gap-5 xl:grid-cols-[1.25fr_1fr]">
        <Card>
          <CardHeader title="Trip details" desc="All fields are shared only with the control room and your trip members." icon={Flag} />
          <form onSubmit={submit} className="grid gap-4 px-5 pb-5 sm:grid-cols-2">
            <Field label="Destination" required className="sm:col-span-2"><DestinationSearch value={dest} onPick={setDest} /></Field>
            <Field label="Trip name"><Input value={form.title} onChange={up('title')} placeholder={dest ? `${dest.name} trip` : 'e.g. Heritage weekend'} /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Travellers"><Input icon={Users} type="number" min={1} max={50} value={form.travellers} onChange={up('travellers')} /></Field>
              <Field label="Purpose"><Select value={form.purpose} onChange={up('purpose')}>{['Leisure', 'Adventure', 'Pilgrimage', 'Business', 'Education'].map((x) => <option key={x}>{x}</option>)}</Select></Field>
            </div>
            <Field label="Start date" required><Input icon={CalendarDays} type="date" value={form.startDate} onChange={up('startDate')} required /></Field>
            <Field label="End date" required><Input icon={CalendarDays} type="date" value={form.endDate} min={form.startDate} onChange={up('endDate')} required /></Field>
            <Field label="Nationality" required><Input icon={Globe} value={form.nationality} onChange={up('nationality')} required /></Field>
            <div className="grid grid-cols-[120px_1fr] gap-3">
              <Field label="ID type"><Select value={form.idType} onChange={up('idType')}>{['Aadhaar', 'Passport', 'Driving licence', 'Voter ID'].map((x) => <option key={x}>{x}</option>)}</Select></Field>
              <Field label="ID reference"><Input icon={IdCard} value={form.idRef} onChange={up('idRef')} placeholder="Number on the ID" /></Field>
            </div>
            <div className="rounded-2xl border border-line bg-surface-2 p-4 sm:col-span-2">
              <div className="mb-3 flex items-center gap-2 text-[14px] font-semibold"><ShieldCheck className="size-4 text-accent-soft-fg" /> Emergency contact <span className="font-normal text-subtle">· alerted by SMS when you raise an SOS</span></div>
              <div className="grid gap-3 sm:grid-cols-3">
                <Input icon={UserRound} value={form.ecName} onChange={up('ecName')} placeholder="Name" required />
                <Input icon={Phone} value={form.ecPhone} onChange={up('ecPhone')} placeholder="+91 phone" required />
                <Input value={form.ecRelation} onChange={up('ecRelation')} placeholder="Relation (e.g. Father)" />
              </div>
            </div>
            <Field label="Accommodation"><Input icon={BedDouble} value={form.accommodation} onChange={up('accommodation')} placeholder="Hotel / homestay name" /></Field>
            <Field label="Notes for the control room"><Textarea value={form.description} onChange={up('description')} placeholder="Places you plan to visit, medical needs…" className="min-h-11" /></Field>
            <div className="flex justify-end sm:col-span-2"><Button type="submit" size="lg" icon={Plus} loading={busy}>Create trip &amp; activate tracking</Button></div>
          </form>
        </Card>
        <DestinationPreview dest={dest} zones={zones.data || []} />
      </div>

      <div className="mt-8 mb-4 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-[22px] font-semibold">My trips</h2>
          <p className="text-[14px] text-muted">Group trips share one Trip ID. Members can join with it and see each other's safety status.</p>
        </div>
        <form onSubmit={join} className="flex gap-2">
          <Input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="Trip ID, e.g. TS-4F7A21" className="w-56 font-mono" />
          <Button type="submit" variant="secondary" icon={LogIn} loading={joining} disabled={!code}>Join trip</Button>
        </form>
      </div>
      <div className="grid gap-4 2xl:grid-cols-2">
        {trips.loading && [0, 1].map((k) => <Skeleton key={k} className="h-44" />)}
        {!trips.loading && (trips.data || []).length === 0 && <Card className="2xl:col-span-2"><Empty icon={Flag} title="No trips yet" desc="Create your first trip above or join a group with its Trip ID." /></Card>}
        {(trips.data || []).map((t, i) => (
          <TripCard key={t.id} trip={t} me={user} i={i} onChange={(nt) => { trips.setData((list) => list.map((x) => (x.id === nt.id ? nt : x))); refresh() }} />
        ))}
      </div>
    </div>
  )
}

