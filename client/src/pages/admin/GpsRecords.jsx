import { useMemo, useState } from 'react'
import { Download, Map } from 'lucide-react'
import { downloadUrl } from '../../lib/api'
import { useData, useLiveEvent, useTheme } from '../../lib/store'
import { ago, coords, fmtDateTime, RISK } from '../../lib/utils'
import { Badge, Button, Card, PageHeader, Segmented, Select, Skeleton } from '../../components/ui'
import { RiskBadge } from '../../components/bits'
import MapView, { esc } from '../../components/MapView'

export default function GpsRecords() {
  const { theme } = useTheme()
  const [level, setLevel] = useState('ALL')
  const [who, setWho] = useState('')
  const q = `/admin/locations?limit=400${level !== 'ALL' ? `&level=${level}` : ''}${who ? `&userId=${who}` : ''}`
  const rows = useData(q, [q])
  const tourists = useData('/admin/tourists')
  useLiveEvent((ev) => { if (ev === 'location') rows.reload(true) })
  const data = rows.data || []
  const markers = useMemo(() => data.slice(0, 250).map((l) => ({ id: l.id, lat: l.latitude, lon: l.longitude, className: 'ts-dot', style: `background:${RISK[l.level]?.hex}`, popup: `<b>${esc(l.fullName)}</b><br/>${esc(l.zone)}<br/><span style="color:var(--fg-muted)">${esc(fmtDateTime(l.createdAt))}</span>` })), [data])
  return (
    <div>
      <PageHeader eyebrow="GPS records" title="Location records" desc="Every location fix received from tourists, with the risk level assessed at that moment."
        actions={<a href={downloadUrl('/admin/reports/locations.csv')}><Button variant="secondary" icon={Download}>Export CSV</Button></a>} />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Segmented value={level} onChange={setLevel} options={[{ value: 'ALL', label: 'All' }, ...Object.entries(RISK).map(([k, v]) => ({ value: k, label: v.label }))]} />
        <div className="w-64"><Select value={who} onChange={(e) => setWho(e.target.value)}><option value="">All tourists</option>{(tourists.data || []).map((t) => <option key={t.id} value={t.id}>{t.fullName}</option>)}</Select></div>
        <Badge className="ml-auto">{data.length} records</Badge>
      </div>
      <div className="grid gap-5 xl:grid-cols-[1fr_1.1fr]">
        <Card className="h-[640px] overflow-hidden">
          <MapView theme={theme} center={[17.4, 78.47]} zoom={11} markers={markers} fit={data.slice(0, 120).map((l) => [l.latitude, l.longitude])} fitKey={q + data.length} />
        </Card>
        <Card className="max-h-[640px] overflow-auto">
          {rows.loading ? <div className="space-y-2 p-5">{[0, 1, 2, 3, 4].map((k) => <Skeleton key={k} className="h-10" />)}</div> : (
            <table className="w-full text-[13.5px]">
              <thead className="sticky top-0 z-10"><tr className="border-b border-line bg-surface-2 text-left text-[12px] font-semibold tracking-wide text-subtle uppercase"><th className="px-4 py-3">Time</th><th className="px-3 py-3">Tourist</th><th className="px-3 py-3">Risk</th><th className="px-3 py-3">Zone</th><th className="px-4 py-3">Coordinates</th></tr></thead>
              <tbody>
                {data.map((l) => (
                  <tr key={l.id} className="border-b border-line hover:bg-surface-hover">
                    <td className="px-4 py-2.5 whitespace-nowrap text-muted" title={fmtDateTime(l.createdAt)}>{ago(l.createdAt)}</td>
                    <td className="px-3 py-2.5"><div className="font-medium">{l.fullName}</div><div className="text-[11.5px] text-subtle">{l.source === 'manual' ? 'manual' : 'GPS'}{l.accuracy ? ` ±${l.accuracy} m` : ''}</div></td>
                    <td className="px-3 py-2.5"><RiskBadge level={l.level} /> <span className="ml-1 font-mono text-[12px] text-subtle">{l.score}</span></td>
                    <td className="max-w-[200px] truncate px-3 py-2.5 text-muted">{l.zone}</td>
                    <td className="px-4 py-2.5 font-mono text-[12px] text-muted">{coords(l.latitude, l.longitude)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {!rows.loading && data.length === 0 && <div className="grid h-40 place-items-center text-muted"><Map className="size-6" />No records</div>}
        </Card>
      </div>
    </div>
  )
}
