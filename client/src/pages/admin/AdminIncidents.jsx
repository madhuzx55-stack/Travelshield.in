import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Clock, Mail, MapPin, MessageSquare, Phone, ShieldAlert, UserRound } from 'lucide-react'
import { toast } from 'sonner'
import { api } from '../../lib/api'
import { useData, useLiveEvent } from '../../lib/store'
import { ago, cn, coords, fmtDateTime, gmapsDir, STATUS } from '../../lib/utils'
import { Avatar, Badge, Button, Card, Empty, Input, PageHeader, Segmented, Skeleton, Textarea } from '../../components/ui'
import { RiskBadge, SeverityBadge, StatusBadge } from '../../components/bits'
import { IncidentMap, Thread, Timeline } from '../Incidents'

const NEXT = { OPEN: ['ACKNOWLEDGED', 'IN_PROGRESS', 'RESOLVED'], ACKNOWLEDGED: ['IN_PROGRESS', 'RESOLVED'], IN_PROGRESS: ['RESOLVED'], RESOLVED: ['OPEN'] }
const ACTION = { ACKNOWLEDGED: 'Acknowledge', IN_PROGRESS: 'Dispatch / in progress', RESOLVED: 'Resolve', OPEN: 'Re-open' }

export default function AdminIncidents() {
  const [sp, setSp] = useSearchParams()
  const [filter, setFilter] = useState('ACTIVE')
  const [q, setQ] = useState('')
  const list = useData('/admin/incidents')
  const sel = sp.get('open')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(null)
  const tourists = useData('/admin/tourists')

  useLiveEvent((ev, data) => {
    if (ev !== 'incident') return
    list.setData((rows) => [data, ...(rows || []).filter((r) => r.id !== data.id)].sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1)))
  })
  const rows = useMemo(() => (list.data || []).filter((x) => (filter === 'ALL' ? true : filter === 'ACTIVE' ? x.status !== 'RESOLVED' : x.status === filter))
    .filter((x) => !q || `${x.code} ${x.touristName} ${x.typeLabel} ${x.zone}`.toLowerCase().includes(q.toLowerCase())), [list.data, filter, q])
  useEffect(() => { if (!sel && rows.length) setSp({ open: rows[0].id }, { replace: true }) }, [rows.length]) // eslint-disable-line react-hooks/exhaustive-deps
  const cur = (list.data || []).find((x) => x.id === sel)
  const tourist = (tourists.data || []).find((t) => t.id === cur?.userId)
  const update = (inc) => list.setData((r) => r.map((x) => (x.id === inc.id ? inc : x)))

  const setStatus = async (status) => {
    setBusy(status)
    try {
      update(await api(`/admin/incidents/${cur.id}`, { method: 'PATCH', body: { status, note } }))
      setNote('')
      toast.success(`${cur.code} → ${STATUS[status].label}`)
    } catch (e) { toast.error(e.message) } finally { setBusy(null) }
  }

  const counts = (s) => (list.data || []).filter((x) => (s === 'ACTIVE' ? x.status !== 'RESOLVED' : x.status === s)).length
  return (
    <div>
      <PageHeader eyebrow="Incident response" title="Incident board" desc="Every SOS, report and automatic alert, from first report to resolution. Updates reach the tourist instantly." />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Segmented value={filter} onChange={setFilter} options={[{ value: 'ACTIVE', label: 'Active', count: counts('ACTIVE') }, { value: 'OPEN', label: 'Open', count: counts('OPEN') }, { value: 'IN_PROGRESS', label: 'In progress', count: counts('IN_PROGRESS') }, { value: 'RESOLVED', label: 'Resolved', count: counts('RESOLVED') }, { value: 'ALL', label: 'All' }]} />
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search code, tourist, type, zone…" wrapClass="w-full sm:w-72 sm:ml-auto" />
      </div>
      <Card className="grid min-h-[640px] overflow-hidden lg:grid-cols-[360px_1fr]">
        <ul className="max-h-[820px] overflow-y-auto border-line lg:border-r">
          {list.loading && <div className="space-y-2 p-4"><Skeleton className="h-20" /><Skeleton className="h-20" /></div>}
          {!list.loading && rows.length === 0 && <Empty icon={ShieldAlert} title="No incidents" desc="Nothing matches this filter." />}
          {rows.map((x) => (
            <li key={x.id}>
              <button onClick={() => setSp({ open: x.id })} className={cn('flex w-full gap-3 border-b border-line px-4 py-3.5 text-left transition-colors', sel === x.id ? 'bg-surface-hover' : 'hover:bg-surface-hover/60')}>
                <span className={cn('mt-1 w-1 shrink-0 self-stretch rounded-full', x.severity === 'CRITICAL' ? 'bg-danger' : x.severity === 'HIGH' ? 'bg-[#ff7a45]' : x.severity === 'MEDIUM' ? 'bg-warning' : 'bg-line-strong')} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center justify-between gap-2"><span className="truncate text-[14px] font-semibold">{x.typeLabel}</span><StatusBadge status={x.status} /></span>
                  <span className="mt-0.5 block truncate text-[13px] text-muted">{x.touristName} · {x.code}</span>
                  <span className="block truncate text-[12.5px] text-subtle">{ago(x.createdAt)}{x.zone && x.zone !== 'No risk zone' ? ` · ${x.zone}` : ''}{x.source?.startsWith('auto') ? ' · auto' : x.source === 'sos' ? ' · SOS' : ''}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
        {cur ? (
          <div className="space-y-5 p-5 lg:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2"><h2 className="font-display text-[22px] font-semibold">{cur.typeLabel}</h2><SeverityBadge severity={cur.severity} /><StatusBadge status={cur.status} />{cur.source?.startsWith('auto') && <Badge tone="info">Automatic</Badge>}{cur.source === 'sos' && <Badge tone="danger">SOS</Badge>}</div>
                <div className="mt-1 flex flex-wrap gap-x-4 text-[13px] text-muted"><span className="font-mono">{cur.code}</span><span className="inline-flex items-center gap-1.5"><Clock className="size-3.5" />{fmtDateTime(cur.createdAt)}</span>{cur.tripCode && <span>Trip {cur.tripCode}</span>}</div>
              </div>
            </div>
            {cur.message && <p className="rounded-xl border border-line bg-surface-2 px-4 py-3 text-[14.5px]">“{cur.message}”</p>}
            <div className="grid gap-5 2xl:grid-cols-[1.2fr_1fr]">
              <div className="space-y-3">
                <IncidentMap incident={cur} height={260} />
                <div className="flex flex-wrap items-center gap-2 text-[13px] text-muted">
                  <MapPin className="size-3.5" /><span className="font-mono">{coords(cur.latitude, cur.longitude)}</span>{cur.riskLevel && <RiskBadge level={cur.riskLevel} />}<span>{cur.zone}</span>
                  {cur.latitude != null && <a href={gmapsDir(cur.latitude, cur.longitude)} target="_blank" rel="noreferrer" className="ml-auto font-medium text-accent-soft-fg hover:underline">Directions</a>}
                </div>
                {tourist && (
                  <div className="rounded-2xl border border-line p-4">
                    <div className="flex items-center gap-3">
                      <Avatar name={tourist.fullName} size={40} />
                      <div className="min-w-0 flex-1"><div className="font-semibold">{tourist.fullName}</div><div className="font-mono text-[12px] text-muted">{tourist.touristId} · {tourist.nationality}</div></div>
                      <a href={`tel:${tourist.phone}`}><Button size="sm" variant="secondary" icon={Phone}>Call</Button></a>
                    </div>
                    <div className="mt-3 grid gap-2 text-[13px] sm:grid-cols-2">
                      <div className="flex items-center gap-2 text-muted"><Mail className="size-3.5" />{tourist.email}</div>
                      <div className="flex items-center gap-2 text-muted"><Phone className="size-3.5" />{tourist.phone}</div>
                      <div className="flex items-center gap-2 text-muted"><UserRound className="size-3.5" />{[tourist.emergencyContact?.name, tourist.emergencyContact?.relation && `(${tourist.emergencyContact.relation})`, tourist.emergencyContact?.phone].filter(Boolean).join(' ') || 'No emergency contact'}</div>
                      <div className="text-muted">Blood {tourist.bloodGroup || '—'} · Allergies {tourist.allergies || 'none'}</div>
                    </div>
                  </div>
                )}
              </div>
              <div>
                <div className="mb-2 text-[13px] font-semibold">Response workflow</div>
                <Textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note for the record and the tourist (e.g. patrol dispatched from Charminar PS)" className="min-h-20" />
                <div className="mt-2 flex flex-wrap gap-2">
                  {(NEXT[cur.status] || []).map((s) => (
                    <Button key={s} size="sm" variant={s === 'RESOLVED' ? 'primary' : s === 'OPEN' ? 'ghost' : 'secondary'} loading={busy === s} onClick={() => setStatus(s)}>{ACTION[s]}</Button>
                  ))}
                </div>
                <div className="mt-5 mb-2 text-[13px] font-semibold">Timeline</div>
                <Timeline incident={cur} />
                <div className="mt-4 mb-1.5 text-[13px] font-semibold">Alerts sent</div>
                <ul className="space-y-1.5">
                  {(cur.notified || []).map((n, i) => <li key={i} className="flex items-center justify-between gap-2 text-[13px]"><span>{n.label}{n.to ? ` · ${n.to}` : ''}</span><Badge tone={n.status === 'sent' ? 'success' : n.status === 'demo' ? 'info' : 'danger'}>{n.status === 'demo' ? 'demo SMS' : n.status}</Badge></li>)}
                </ul>
              </div>
            </div>
            <div>
              <div className="mb-2 flex items-center gap-2 text-[13px] font-semibold"><MessageSquare className="size-4" /> Conversation with the tourist</div>
              <Thread incident={cur} onUpdate={update} role="admin" />
            </div>
          </div>
        ) : <Empty icon={ShieldAlert} title="Select an incident" desc="Pick an incident on the left to respond." />}
      </Card>
    </div>
  )
}
