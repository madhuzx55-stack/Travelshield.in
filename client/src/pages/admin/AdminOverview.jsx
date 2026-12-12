import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { motion } from 'motion/react'
import { Activity, AlertOctagon, ArrowRight, Blocks, Clock, Globe2, Map, Radio, ShieldAlert, Timer, Users } from 'lucide-react'
import { useData, useLiveEvent, useTheme } from '../../lib/store'
import { ago, cn, coords, RISK, ZONE } from '../../lib/utils'
import { Avatar, Badge, Card, CardHeader, CountUp, PageHeader, Segmented, Skeleton, stagger } from '../../components/ui'
import { Donut, HBars, Legend2, RiskBadge, SeverityBadge, StatusBadge, TrendChart } from '../../components/bits'
import MapView, { esc } from '../../components/MapView'

const REGIONS = { all: null, Hyderabad: [17.40, 78.46], Goa: [15.53, 73.78], Manali: [32.27, 77.19] }

function Stat({ label, value, icon: Icon, hint, tone, i }) {
  return (
    <motion.div {...stagger(i)}>
      <Card className="h-full p-5">
        <div className="flex items-center justify-between text-[13.5px] font-medium text-muted">{label}<Icon className={cn('size-5', tone || 'text-subtle')} strokeWidth={1.8} /></div>
        <div className="mt-3 font-display text-[32px] leading-none font-semibold">{typeof value === 'number' ? <CountUp value={value} /> : value}</div>
        {hint && <div className="mt-2 text-[13px] text-subtle">{hint}</div>}
      </Card>
    </motion.div>
  )
}

export default function AdminOverview() {
  const { theme } = useTheme()
  const nav = useNavigate()
  const { data, loading, reload } = useData('/admin/overview')
  const [region, setRegion] = useState('Hyderabad')
  const [fitKey, setFitKey] = useState(0)
  useLiveEvent(() => reload(true))

  const markers = useMemo(() => (data?.live || []).map((t) => ({
    id: t.id, lat: t.latitude, lon: t.longitude, className: 'ts-pin', z: t.level === 'HIGH' ? 4 : 2,
    style: `background:${RISK[t.level]?.hex || '#999'};color:#0b0b0b`, html: esc(t.fullName.split(' ').map((w) => w[0]).join('')),
    popup: `<b>${esc(t.fullName)}</b> · ${esc(t.touristId || '')}<br/><span style="color:var(--fg-muted)">${esc(t.zone)} · ${esc(RISK[t.level]?.label || '')} ${t.score}/100<br/>Updated ${esc(ago(t.at))}</span>`,
    onClick: () => nav(`/app/admin/tourists?open=${t.id}`),
  })).concat((data?.openIncidents || []).filter((i) => i.latitude != null).map((i) => ({
    id: `inc-${i.id}`, lat: i.latitude + 0.0006, lon: i.longitude + 0.0006, className: 'ts-inc', html: '!', z: 5,
    popup: `<b>${esc(i.typeLabel)}</b> · ${esc(i.code)}<br/><span style="color:var(--fg-muted)">${esc(i.touristName)} · ${esc(ago(i.createdAt))}</span>`,
  }))), [data, nav])

  const fit = useMemo(() => {
    if (region !== 'all') return [REGIONS[region], [REGIONS[region][0] + 0.06, REGIONS[region][1] + 0.06], [REGIONS[region][0] - 0.06, REGIONS[region][1] - 0.06]]
    return (data?.live || []).map((t) => [t.latitude, t.longitude])
  }, [data, region])

  if (loading && !data) return <div className="space-y-5"><div className="grid grid-cols-2 gap-4 xl:grid-cols-4">{[0, 1, 2, 3].map((k) => <Skeleton key={k} className="h-32" />)}</div><Skeleton className="h-[520px]" /></div>
  const c = data.counts
  const dist = Object.entries(RISK).map(([k, v]) => ({ name: v.label, value: data.riskDistribution[k] || 0, color: v.hex }))

  return (
    <div className="space-y-5">
      <PageHeader eyebrow="Admin overview" title="Safety operations snapshot" desc="Live view of registered tourists, open incidents, GPS records and risk across monitored destinations."
        actions={<Badge tone="success" dot>Storage: {data.storage === 'mongodb' ? 'MongoDB' : 'local data file'}</Badge>} />

      {c.critical + c.openIncidents > 0 && (
        <Link to="/app/admin/incidents" className="flex flex-wrap items-center gap-3 rounded-2xl border border-danger/40 bg-danger-soft px-5 py-3.5">
          <AlertOctagon className="size-5 text-danger" />
          <span className="flex-1 text-[14.5px]"><b>{c.openIncidents} open incident{c.openIncidents === 1 ? '' : 's'}</b>{c.critical ? `, ${c.critical} critical` : ''} need attention{c.inactivity ? ` · ${c.inactivity} inactivity alert${c.inactivity > 1 ? 's' : ''}` : ''}.</span>
          <span className="inline-flex items-center gap-1 text-[13.5px] font-semibold text-danger">Open incident board <ArrowRight className="size-4" /></span>
        </Link>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
        <Stat i={0} label="Registered tourists" value={c.tourists} icon={Users} hint={`${c.verified} identity-verified`} />
        <Stat i={1} label="Open incidents" value={c.openIncidents} icon={ShieldAlert} tone={c.openIncidents ? 'text-danger' : ''} hint={`${c.incidents} reported in total`} />
        <Stat i={2} label="GPS records" value={c.gpsRecords} icon={Map} hint="Location fixes stored" />
        <Stat i={3} label="High risk now" value={c.highRiskNow} icon={AlertOctagon} tone={c.highRiskNow ? 'text-danger' : ''} hint={`${c.activeTrips} active trips`} />
        <Stat i={4} label="Avg. response" value={c.avgAckMinutes != null ? `${c.avgAckMinutes} min` : '—'} icon={Clock} hint="Report to acknowledgement" />
        <Stat i={5} label="System" value="ONLINE" icon={Radio} tone="text-success" hint={`${c.zones} geo-fences · ${c.online} live sessions`} />
      </div>

      <div className="grid gap-5 xl:grid-cols-[1.7fr_1fr]">
        <Card className="flex flex-col overflow-hidden">
          <CardHeader title="Live tourist map" desc="Latest position of every tourist, coloured by risk, with open incidents" icon={Globe2}
            action={<Segmented size="sm" value={region} onChange={(v) => { setRegion(v); setFitKey((k) => k + 1) }} options={Object.keys(REGIONS).map((r) => ({ value: r, label: r === 'all' ? 'All' : r }))} />} />
          <div className="min-h-[520px] flex-1 border-t border-line">
            <MapView theme={theme} zoom={5} center={[20.5, 78.5]} zones={data.zones} markers={markers} fit={fit} fitKey={`${fitKey}-${region}`} />
          </div>
        </Card>
        <div className="space-y-5">
          <Card>
            <CardHeader title="Risk distribution" desc="Tourists by current risk level" icon={Activity} />
            <div className="grid grid-cols-[170px_1fr] items-center gap-4 px-5 pb-5">
              <Donut data={dist} height={170} sub="tourists" />
              <div className="space-y-2.5">
                {dist.map((d) => (
                  <div key={d.name}>
                    <div className="flex justify-between text-[13.5px]"><span className="flex items-center gap-2"><span className="size-2.5 rounded-full" style={{ background: d.color }} />{d.name}</span><span className="font-semibold tnum">{d.value}</span></div>
                    <div className="mt-1 h-1.5 rounded-full bg-surface-2"><div className="h-full rounded-full" style={{ width: `${(d.value / Math.max(1, c.tourists)) * 100}%`, background: d.color }} /></div>
                  </div>
                ))}
              </div>
            </div>
          </Card>
          <Card>
            <CardHeader title="Open incidents" icon={ShieldAlert} action={<Link to="/app/admin/incidents" className="text-[13px] font-medium text-muted hover:text-fg">Board</Link>} />
            <ul className="px-2 pb-3">
              {data.openIncidents.length === 0 && <li className="px-3 py-6 text-center text-[14px] text-muted">No open incidents.</li>}
              {data.openIncidents.map((i) => (
                <li key={i.id}>
                  <Link to={`/app/admin/incidents?open=${i.id}`} className="flex items-center gap-3 rounded-xl px-3 py-2.5 hover:bg-surface-hover">
                    <Avatar name={i.touristName} size={34} />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[14px] font-semibold">{i.typeLabel}</div>
                      <div className="truncate text-[12.5px] text-muted">{i.touristName} · {i.code} · {ago(i.createdAt)}</div>
                    </div>
                    <div className="flex flex-col items-end gap-1"><StatusBadge status={i.status} /><SeverityBadge severity={i.severity} /></div>
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader title="Incidents, last 14 days" desc="Reported vs resolved per day" icon={Activity} />
          <div className="px-3 pb-4"><TrendChart data={data.incidentTrend} keys={[{ key: 'reported', label: 'Reported', color: '#ff5f5f' }, { key: 'resolved', label: 'Resolved', color: '#3fd68a' }]} height={250} /></div>
        </Card>
        <Card>
          <CardHeader title="Incidents by type" desc="All time" icon={ShieldAlert} />
          <div className="px-3 pb-4"><HBars data={data.incidentTypes} height={250} color="#c8f04a" /></div>
        </Card>
      </div>

      <div className="grid gap-5 xl:grid-cols-[1.6fr_1fr]">
        <Card className="overflow-hidden">
          <CardHeader title="Recent monitored locations" desc="Latest GPS fixes from all tourists" icon={Map} action={<Link to="/app/admin/gps" className="text-[13px] font-medium text-muted hover:text-fg">All GPS records</Link>} />
          <div className="overflow-x-auto">
            <table className="w-full text-[13.5px]">
              <thead><tr className="border-y border-line bg-surface-2 text-left text-[12px] font-semibold tracking-wide text-subtle uppercase"><th className="px-5 py-2.5">Tourist</th><th className="px-3 py-2.5">Risk</th><th className="px-3 py-2.5">Zone</th><th className="px-3 py-2.5">Coordinates</th><th className="px-5 py-2.5 text-right">Time</th></tr></thead>
              <tbody>
                {data.recentLocations.slice(0, 10).map((l) => (
                  <tr key={l.id} className="border-b border-line last:border-0 hover:bg-surface-hover">
                    <td className="px-5 py-2.5"><div className="font-medium">{l.fullName}</div><div className="font-mono text-[11.5px] text-subtle">{l.touristId}</div></td>
                    <td className="px-3 py-2.5"><RiskBadge level={l.level} /></td>
                    <td className="max-w-[240px] truncate px-3 py-2.5 text-muted">{l.zone}</td>
                    <td className="px-3 py-2.5 font-mono text-[12.5px] text-muted">{coords(l.latitude, l.longitude)}</td>
                    <td className="px-5 py-2.5 text-right text-muted">{ago(l.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
        <div className="space-y-5">
          <Card>
            <CardHeader title="Tourists needing attention" icon={Timer} />
            <ul className="px-2 pb-3">
              {data.live.filter((t) => t.level === 'HIGH' || t.inactivityAlertAt).map((t) => (
                <li key={t.id}>
                  <Link to={`/app/admin/tourists?open=${t.id}`} className="flex items-center gap-3 rounded-xl px-3 py-2.5 hover:bg-surface-hover">
                    <Avatar name={t.fullName} size={34} />
                    <div className="min-w-0 flex-1"><div className="text-[14px] font-semibold">{t.fullName}</div><div className="truncate text-[12.5px] text-muted">{t.inactivityAlertAt ? `No movement since ${ago(t.movedAt || t.at)}` : t.zone}</div></div>
                    {t.inactivityAlertAt ? <Badge tone="warning">Inactive</Badge> : <RiskBadge level={t.level} />}
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
          <Card className="p-5">
            <div className="flex items-center gap-3">
              <span className="grid size-10 place-items-center rounded-xl bg-accent-soft text-accent-soft-fg"><Blocks className="size-5" /></span>
              <div className="min-w-0">
                <div className="font-semibold">Identity ledger {data.chain.valid ? 'intact' : 'BROKEN'}</div>
                <div className="truncate font-mono text-[12px] text-muted">{data.chain.length} blocks · head {data.chain.head?.slice(0, 16)}…</div>
              </div>
              <Badge tone={data.chain.valid ? 'success' : 'danger'} className="ml-auto">{data.chain.valid ? 'Valid' : 'Tampered'}</Badge>
            </div>
            <div className="mt-4 flex flex-wrap gap-1.5">
              {Object.entries(ZONE).map(([k, z]) => <Badge key={k} tone={z.tone}>{data.zones.filter((x) => x.type === k).length} {z.label}</Badge>)}
            </div>
          </Card>
        </div>
      </div>
      <div className="hidden"><Legend2 data={dist} /></div>
    </div>
  )
}
