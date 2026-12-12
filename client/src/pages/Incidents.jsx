import { useEffect, useMemo, useState } from 'react'
import { motion } from 'motion/react'
import { CheckCircle2, Clock, FilePlus2, MapPin, MessageSquare, Radio, Send, ShieldAlert, Siren, UserRound, XCircle } from 'lucide-react'
import { toast } from 'sonner'
import { api } from '../lib/api'
import { useAuth, useData, useLiveEvent, useLocationTracker, useTheme } from '../lib/store'
import { ago, cn, coords, fmtDateTime, STATUS } from '../lib/utils'
import { Badge, Button, Card, CardHeader, Chips, Empty, Field, PageHeader, Skeleton, stagger, Textarea } from '../components/ui'
import { RiskBadge, SeverityBadge, StatusBadge } from '../components/bits'
import MapView from '../components/MapView'
import { useSos } from '../components/Sos'

export function Timeline({ incident }) {
  return (
    <ol className="relative space-y-1 before:absolute before:top-3 before:bottom-3 before:left-[11px] before:w-px before:bg-line">
      {(incident.timeline || []).map((t, i) => (
        <motion.li key={i} {...stagger(i)} className="relative flex gap-3 py-1.5">
          <span className={cn('relative mt-1 grid size-[23px] shrink-0 place-items-center rounded-full border-2 border-surface', t.status === 'RESOLVED' ? 'bg-success' : t.status === 'OPEN' ? 'bg-danger' : t.status === 'ACKNOWLEDGED' ? 'bg-warning' : 'bg-info')}>
            {t.status === 'RESOLVED' ? <CheckCircle2 className="size-3 text-white" /> : <span className="size-1.5 rounded-full bg-white" />}
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-[14px]"><span className="font-semibold">{STATUS[t.status]?.label}</span><span className="text-[12.5px] text-subtle">{fmtDateTime(t.at)} · {t.by}</span></div>
            {t.note && <div className="text-[13.5px] text-muted">{t.note}</div>}
          </div>
        </motion.li>
      ))}
    </ol>
  )
}

export function Thread({ incident, onUpdate, role }) {
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const send = async (e) => {
    e.preventDefault()
    if (!text.trim()) return
    setBusy(true)
    try {
      onUpdate(await api(`/incidents/${incident.id}/notes`, { method: 'POST', body: { text } }))
      setText('')
    } catch (err) { toast.error(err.message) } finally { setBusy(false) }
  }
  return (
    <div>
      <div className="max-h-72 space-y-2 overflow-y-auto">
        {(incident.notes || []).length === 0 && <div className="py-3 text-[13.5px] text-subtle">No messages yet.</div>}
        {(incident.notes || []).map((n, i) => {
          const mine = n.role === role
          return (
            <div key={i} className={cn('flex', mine ? 'justify-end' : 'justify-start')}>
              <div className={cn('max-w-[85%] rounded-2xl px-3.5 py-2 text-[14px]', mine ? 'rounded-br-md bg-accent text-accent-fg' : 'rounded-bl-md border border-line bg-surface-2')}>
                <div className={cn('text-[11.5px] font-semibold', mine ? 'opacity-70' : 'text-subtle')}>{n.role === 'admin' ? 'Control room' : n.by} · {ago(n.at)}</div>
                {n.text}
              </div>
            </div>
          )
        })}
      </div>
      {incident.status !== 'RESOLVED' && (
        <form onSubmit={send} className="mt-3 flex gap-2">
          <input value={text} onChange={(e) => setText(e.target.value)} placeholder={role === 'admin' ? 'Message the tourist…' : 'Message the control room…'}
            className="h-10 flex-1 rounded-xl border border-line bg-surface px-3.5 text-[14px] outline-none focus:border-accent" />
          <Button type="submit" icon={Send} loading={busy}>Send</Button>
        </form>
      )}
    </div>
  )
}

export function IncidentMap({ incident, height = 220 }) {
  const { theme } = useTheme()
  if (incident.latitude == null) return <div className="grid place-items-center rounded-xl border border-dashed border-line text-[13.5px] text-subtle" style={{ height }}>No location was attached</div>
  return (
    <div className="overflow-hidden rounded-xl border border-line" style={{ height }}>
      <MapView theme={theme} center={[incident.latitude, incident.longitude]} zoom={15}
        markers={[{ id: 'inc', lat: incident.latitude, lon: incident.longitude, className: 'ts-inc', html: '!' }]} />
    </div>
  )
}

export default function Incidents() {
  const { user, meta } = useAuth()
  const tracker = useLocationTracker()
  const sos = useSos()
  const list = useData('/incidents')
  const [sel, setSel] = useState(null)
  const [type, setType] = useState('THEFT')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  useLiveEvent((ev, data) => {
    if (ev !== 'incident' || data.userId !== user.id) return
    list.setData((rows) => [data, ...(rows || []).filter((r) => r.id !== data.id)].sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1)))
  })
  useEffect(() => { if (!sel && list.data?.length) setSel(list.data[0].id) }, [list.data]) // eslint-disable-line react-hooks/exhaustive-deps
  const cur = useMemo(() => (list.data || []).find((x) => x.id === sel), [list.data, sel])
  const update = (inc) => list.setData((rows) => rows.map((r) => (r.id === inc.id ? inc : r)))

  const types = (meta?.incidentTypes || []).filter((t) => t.value !== 'SOS').map((t) => ({ value: t.value, label: t.label }))
  const last = user.lastLocation
  const loc = tracker.pos || (last ? { lat: last.latitude, lng: last.longitude, accuracy: last.accuracy, source: 'last' } : null)

  const report = async (e) => {
    e.preventDefault()
    setBusy(true)
    try {
      const inc = await api('/incidents', { method: 'POST', body: { type, message, source: 'manual', lat: loc?.lat, lng: loc?.lng, accuracy: loc?.accuracy, locationSource: loc?.source === 'manual' ? 'manual' : 'gps' } })
      list.setData((rows) => [inc, ...(rows || [])])
      setSel(inc.id)
      setMessage('')
      toast.success(`Incident ${inc.code} reported`, { description: 'The control room has been alerted.' })
    } catch (err) { toast.error(err.message) } finally { setBusy(false) }
  }

  const cancel = async () => {
    try { update(await api(`/incidents/${cur.id}/cancel`, { method: 'POST' })); toast.success('Marked as resolved') } catch (e) { toast.error(e.message) }
  }

  const open = (list.data || []).filter((x) => x.status !== 'RESOLVED').length
  return (
    <div>
      <PageHeader eyebrow="Incident center" title="Incident center" desc="Raise an SOS or report a safety incident. Every report carries the time, status and your GPS location, and the control room updates it here." />
      <div className="grid gap-5 xl:grid-cols-[1fr_1.35fr]">
        <div className="space-y-5">
          <Card className="relative overflow-hidden border-danger/30 p-6">
            <div className="flex items-center gap-5">
              <button onClick={() => sos.open()} className="sos-ring grid size-24 shrink-0 place-items-center rounded-full bg-danger text-white shadow-pop transition-transform active:scale-95">
                <Siren className="size-9" />
              </button>
              <div>
                <div className="font-display text-[21px] font-semibold">Emergency SOS</div>
                <p className="mt-1 text-[14px] text-muted">Sends your live GPS location to the control room and an SMS alert to your emergency contact, after a short countdown you can cancel.</p>
              </div>
            </div>
          </Card>
          <Card>
            <CardHeader title="Report an incident" desc="For non-life-threatening problems" icon={FilePlus2} />
            <form onSubmit={report} className="space-y-4 px-5 pb-5">
              <Chips single options={types} value={type} onChange={setType} />
              <Field label="What happened?"><Textarea value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Describe the incident, people involved, what you need…" /></Field>
              <div className="flex items-center gap-2 rounded-xl border border-line bg-surface-2 px-3.5 py-2.5 text-[13.5px]">
                <MapPin className="size-4 text-accent-soft-fg" />
                {loc ? <span>Location attached: <span className="font-mono">{coords(loc.lat, loc.lng)}</span>{last?.zone && <span className="text-muted"> · {last.zone}</span>}</span> : <span className="text-muted">No location yet; share it from the Overview page for faster help.</span>}
              </div>
              <Button type="submit" className="w-full" size="lg" icon={ShieldAlert} loading={busy}>Submit report</Button>
            </form>
          </Card>
        </div>

        <Card className="min-h-[560px] overflow-hidden">
          <CardHeader title="My incidents" desc={`${open} open · ${(list.data || []).length} total`} icon={Radio} />
          {list.loading ? <div className="space-y-2 p-5"><Skeleton className="h-16" /><Skeleton className="h-16" /></div> : (list.data || []).length === 0 ? (
            <Empty icon={CheckCircle2} title="No incidents" desc="You have not reported anything. Stay safe!" />
          ) : (
            <div className="grid border-t border-line lg:grid-cols-[300px_1fr]">
              <ul className="max-h-[720px] overflow-y-auto border-line lg:border-r">
                {list.data.map((x) => (
                  <li key={x.id}>
                    <button onClick={() => setSel(x.id)} className={cn('w-full border-b border-line px-4 py-3 text-left transition-colors', sel === x.id ? 'bg-surface-hover' : 'hover:bg-surface-hover/60')}>
                      <div className="flex items-center justify-between gap-2"><span className="font-mono text-[12.5px] font-semibold">{x.code}</span><StatusBadge status={x.status} /></div>
                      <div className="mt-1 text-[14px] font-medium">{x.typeLabel}</div>
                      <div className="text-[12.5px] text-subtle">{ago(x.createdAt)}{x.zone && x.zone !== 'No risk zone' ? ` · ${x.zone}` : ''}</div>
                    </button>
                  </li>
                ))}
              </ul>
              {cur && (
                <div className="space-y-5 p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2"><h3 className="font-display text-[20px] font-semibold">{cur.typeLabel}</h3><SeverityBadge severity={cur.severity} /><StatusBadge status={cur.status} /></div>
                      <div className="mt-1 flex flex-wrap gap-x-4 text-[13px] text-muted">
                        <span className="inline-flex items-center gap-1.5"><Clock className="size-3.5" />{fmtDateTime(cur.createdAt)}</span>
                        <span className="font-mono">{cur.code}</span>
                        {cur.tripCode && <span>Trip {cur.tripCode}</span>}
                      </div>
                    </div>
                    {cur.status !== 'RESOLVED' && <Button size="sm" variant="secondary" icon={XCircle} onClick={cancel}>I'm safe, close it</Button>}
                  </div>
                  {cur.message && <p className="rounded-xl border border-line bg-surface-2 px-4 py-3 text-[14px]">{cur.message}</p>}
                  <div>
                    <IncidentMap incident={cur} height={240} />
                    <div className="mt-2 flex flex-wrap items-center gap-2 text-[12.5px] text-muted">
                      <span className="font-mono">{coords(cur.latitude, cur.longitude)}</span>
                      {cur.riskLevel && <RiskBadge level={cur.riskLevel} />}
                      {cur.zone && <span>{cur.zone}</span>}
                    </div>
                  </div>
                  <div className="grid gap-5 md:grid-cols-2">
                    <div>
                      <div className="mb-2 text-[13px] font-semibold">Status timeline</div>
                      <Timeline incident={cur} />
                    </div>
                    <div>
                      <div className="mb-1.5 text-[13px] font-semibold">Who was alerted</div>
                      <ul className="space-y-1.5">
                        {(cur.notified || []).map((n, i) => (
                          <li key={i} className="flex items-center gap-2 text-[13px]">
                            {n.channel === 'sms' ? <UserRound className="size-3.5 text-subtle" /> : <Radio className="size-3.5 text-subtle" />}
                            <span className="flex-1">{n.label}</span>
                            <Badge tone={n.status === 'sent' ? 'success' : n.status === 'demo' ? 'info' : 'danger'}>{n.status === 'demo' ? 'demo SMS' : n.status}</Badge>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                  <div>
                    <div className="mb-2 flex items-center gap-2 text-[13px] font-semibold"><MessageSquare className="size-4" /> Messages with the control room</div>
                    <Thread incident={cur} onUpdate={update} role="tourist" />
                  </div>
                </div>
              )}
            </div>
          )}
        </Card>
      </div>
    </div>
  )
}
