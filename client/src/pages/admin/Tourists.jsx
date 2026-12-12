import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Ban, BadgeCheck, CheckCircle2, MessageSquare, Search, Send, Users } from 'lucide-react'
import { toast } from 'sonner'
import { api } from '../../lib/api'
import { useData, useTheme } from '../../lib/store'
import { ago, cn, coords, fmtDate, RISK, TRIP_STATUS } from '../../lib/utils'
import { Avatar, Badge, Button, Card, Drawer, Empty, Input, KV, PageHeader, Segmented, Skeleton } from '../../components/ui'
import { RiskBadge, StatusBadge } from '../../components/bits'
import MapView, { esc } from '../../components/MapView'

function TouristDrawer({ id, onClose, onChanged }) {
  const { theme } = useTheme()
  const d = useData(id ? `/admin/tourists/${id}` : null, [id])
  const [msg, setMsg] = useState('')
  const u = d.data?.user
  const trail = (d.data?.trail || []).slice().reverse()
  const send = async () => {
    try { await api(`/admin/tourists/${id}/message`, { method: 'POST', body: { text: msg } }); setMsg(''); toast.success('Message delivered to the tourist') } catch (e) { toast.error(e.message) }
  }
  const setStatus = async (status) => {
    try { await api(`/admin/tourists/${id}`, { method: 'PATCH', body: { status } }); toast.success(status === 'suspended' ? 'Account suspended' : 'Account re-activated'); d.reload(true); onChanged() } catch (e) { toast.error(e.message) }
  }
  return (
    <Drawer open={!!id} onClose={onClose} width={640} title={u?.fullName || 'Tourist'} desc={u ? <span className="font-mono">{u.touristId}</span> : null}
      footer={u && (u.status === 'suspended'
        ? <Button variant="secondary" icon={CheckCircle2} onClick={() => setStatus('active')}>Re-activate account</Button>
        : <Button variant="danger-soft" icon={Ban} onClick={() => setStatus('suspended')}>Suspend account</Button>)}>
      {!u ? <Skeleton className="h-96" /> : (
        <div className="space-y-5">
          <div className="flex flex-wrap gap-2">
            <Badge tone={d.data.identityIntact ? 'success' : 'danger'} icon={BadgeCheck}>{d.data.identityIntact ? 'ID matches ledger' : 'ID mismatch'}</Badge>
            {u.lastLocation && <RiskBadge level={u.lastLocation.level} />}
            {u.inactivityAlertAt && <Badge tone="warning">Inactivity alert</Badge>}
            {u.status === 'suspended' && <Badge tone="danger">Suspended</Badge>}
          </div>
          <div className="h-60 overflow-hidden rounded-xl border border-line">
            {trail.length ? (
              <MapView theme={theme} center={[trail[trail.length - 1].latitude, trail[trail.length - 1].longitude]} zoom={14}
                lines={[{ id: 't', coords: trail.map((p) => [p.latitude, p.longitude]), color: '#5cc4ff', width: 3 }]}
                markers={[...trail.map((p, i) => ({ id: p.id, lat: p.latitude, lon: p.longitude, className: 'ts-dot', style: `background:${RISK[p.level]?.hex}`, z: 1, popup: `${esc(ago(p.createdAt))} · ${esc(p.zone)}`, key: i })), { id: 'last', lat: trail[trail.length - 1].latitude, lon: trail[trail.length - 1].longitude, className: 'ts-me', z: 3 }]}
                fit={trail.map((p) => [p.latitude, p.longitude])} fitKey={id} />
            ) : <div className="grid h-full place-items-center text-[13.5px] text-subtle">No location history</div>}
          </div>
          <div className="grid gap-x-6 sm:grid-cols-2">
            <div className="divide-y divide-line">
              <KV k="Email" v={u.email} /><KV k="Mobile" v={u.phone} /><KV k="Nationality" v={u.nationality} /><KV k="ID" v={`${u.idType} · ${u.idRef}`} />
            </div>
            <div className="divide-y divide-line">
              <KV k="Age · Blood" v={`${u.age || '—'} · ${u.bloodGroup || '—'}`} /><KV k="Allergies" v={u.allergies || 'None'} />
              <KV k="Emergency" v={`${u.emergencyContact?.name || '—'} ${u.emergencyContact?.phone || ''}`} /><KV k="Last seen" v={u.lastLocation ? `${ago(u.lastLocation.at)} · ${coords(u.lastLocation.latitude, u.lastLocation.longitude)}` : '—'} />
            </div>
          </div>
          <div>
            <div className="mb-2 text-[13px] font-semibold">Trips</div>
            <div className="space-y-2">
              {d.data.trips.map((t) => <div key={t.id} className="flex items-center justify-between rounded-xl border border-line px-3 py-2 text-[13.5px]"><span><b>{t.title}</b> <span className="font-mono text-muted">{t.tripCode}</span></span><Badge tone={TRIP_STATUS[t.status]?.tone}>{t.status.toLowerCase()}</Badge></div>)}
            </div>
          </div>
          <div>
            <div className="mb-2 text-[13px] font-semibold">Incidents ({d.data.incidents.length})</div>
            <div className="space-y-2">
              {d.data.incidents.slice(0, 6).map((i) => <div key={i.id} className="flex items-center justify-between rounded-xl border border-line px-3 py-2 text-[13.5px]"><span><b>{i.typeLabel}</b> <span className="text-muted">· {ago(i.createdAt)}</span></span><StatusBadge status={i.status} /></div>)}
              {d.data.incidents.length === 0 && <div className="text-[13.5px] text-subtle">None reported.</div>}
            </div>
          </div>
          <div>
            <div className="mb-2 flex items-center gap-2 text-[13px] font-semibold"><MessageSquare className="size-4" /> Send a message</div>
            <div className="flex gap-2"><Input value={msg} onChange={(e) => setMsg(e.target.value)} placeholder="e.g. Please move away from the riverbank after dark" wrapClass="flex-1" /><Button icon={Send} disabled={!msg.trim()} onClick={send}>Send</Button></div>
          </div>
        </div>
      )}
    </Drawer>
  )
}

export default function Tourists() {
  const [sp, setSp] = useSearchParams()
  const list = useData('/admin/tourists')
  const [q, setQ] = useState('')
  const [f, setF] = useState('all')
  const rows = useMemo(() => (list.data || [])
    .filter((t) => f === 'all' || (f === 'high' ? t.lastLocation?.level === 'HIGH' : f === 'active' ? t.trip?.status === 'ACTIVE' : f === 'attention' ? t.openIncidents || t.inactivityAlertAt : true))
    .filter((t) => !q || `${t.fullName} ${t.touristId} ${t.email} ${t.nationality}`.toLowerCase().includes(q.toLowerCase())), [list.data, q, f])
  return (
    <div>
      <PageHeader eyebrow="Tourist records" title="Registered tourists" desc="Verified identities, active trips, live risk and incident history for every registered tourist." />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Segmented value={f} onChange={setF} options={[{ value: 'all', label: 'All', count: (list.data || []).length }, { value: 'active', label: 'On active trip' }, { value: 'high', label: 'High risk' }, { value: 'attention', label: 'Needs attention' }]} />
        <Input icon={Search} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, Tourist ID, email…" wrapClass="w-full sm:w-80 sm:ml-auto" />
      </div>
      <Card className="overflow-hidden">
        {list.loading ? <div className="space-y-2 p-5">{[0, 1, 2, 3].map((k) => <Skeleton key={k} className="h-14" />)}</div> : rows.length === 0 ? <Empty icon={Users} title="No tourists match" /> : (
          <div className="overflow-x-auto">
            <table className="w-full text-[13.5px]">
              <thead><tr className="border-b border-line bg-surface-2 text-left text-[12px] font-semibold tracking-wide text-subtle uppercase"><th className="px-5 py-3">Tourist</th><th className="px-3 py-3">Nationality · ID</th><th className="px-3 py-3">Trip</th><th className="px-3 py-3">Current risk</th><th className="px-3 py-3">Incidents</th><th className="px-5 py-3 text-right">Last seen</th></tr></thead>
              <tbody>
                {rows.map((t) => (
                  <tr key={t.id} onClick={() => setSp({ open: t.id })} className={cn('cursor-pointer border-b border-line last:border-0 hover:bg-surface-hover', t.status === 'suspended' && 'opacity-60')}>
                    <td className="px-5 py-3"><div className="flex items-center gap-3"><Avatar name={t.fullName} size={34} /><div><div className="font-semibold">{t.fullName}</div><div className="font-mono text-[11.5px] text-subtle">{t.touristId || 'not verified'}</div></div></div></td>
                    <td className="px-3 py-3"><div>{t.nationality || '—'}</div><div className="text-[12px] text-subtle">{t.idType} {t.idRef}</div></td>
                    <td className="px-3 py-3">{t.trip ? <><div className="font-medium">{t.trip.title}</div><div className="text-[12px] text-subtle">{t.trip.tripCode} · {fmtDate(t.trip.startDate, { year: undefined })}–{fmtDate(t.trip.endDate, { year: undefined })}</div></> : <span className="text-subtle">—</span>}</td>
                    <td className="px-3 py-3">{t.lastLocation ? <><RiskBadge level={t.lastLocation.level} /><div className="mt-1 max-w-[220px] truncate text-[12px] text-subtle">{t.lastLocation.zone}</div></> : <span className="text-subtle">No data</span>}</td>
                    <td className="px-3 py-3">{t.openIncidents ? <Badge tone="danger">{t.openIncidents} open</Badge> : <span className="text-muted">{t.incidentCount} total</span>}{t.inactivityAlertAt && <Badge tone="warning" className="ml-1">inactive</Badge>}</td>
                    <td className="px-5 py-3 text-right text-muted">{t.lastLocation ? ago(t.lastLocation.at) : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      <TouristDrawer id={sp.get('open')} onClose={() => setSp({})} onChanged={() => list.reload(true)} />
    </div>
  )
}
