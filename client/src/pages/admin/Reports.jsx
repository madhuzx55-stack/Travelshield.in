import { useEffect, useState } from 'react'
import { Blocks, Download, FileSpreadsheet, Printer, Save, Settings2 } from 'lucide-react'
import { toast } from 'sonner'
import { api, downloadUrl } from '../../lib/api'
import { useData } from '../../lib/store'
import { fmtDateTime } from '../../lib/utils'
import { Badge, Button, Card, CardHeader, Field, Input, PageHeader, Skeleton, Switch } from '../../components/ui'

const REPORTS = [
  ['incidents', 'Incident register', 'Every incident with type, severity, status, location, zone and resolution time.'],
  ['tourists', 'Tourist register', 'Registered tourists with ID type, verification, emergency contact and last known risk.'],
  ['locations', 'GPS location log', 'All location fixes with risk score and zone, for audits and investigations.'],
]

export default function Reports() {
  const ov = useData('/admin/overview')
  const ledger = useData('/admin/ledger')
  const st = useData('/admin/settings')
  const [s, setS] = useState(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => { if (st.data) setS(st.data) }, [st.data])

  const save = async () => {
    setBusy(true)
    try { setS(await api('/admin/settings', { method: 'PATCH', body: s })); toast.success('Settings saved') } catch (e) { toast.error(e.message) } finally { setBusy(false) }
  }
  const c = ov.data?.counts
  return (
    <div>
      <PageHeader eyebrow="Reports & settings" title="Reports, settings and ledger" desc="Download registers, print a safety summary, tune monitoring rules and audit the identity ledger."
        actions={<Button variant="secondary" icon={Printer} onClick={() => window.print()}>Print summary</Button>} />
      <div className="grid gap-5 xl:grid-cols-[1.2fr_1fr]">
        <div className="space-y-5">
          <Card>
            <CardHeader title="Downloadable reports" desc="CSV files open in Excel" icon={FileSpreadsheet} />
            <ul className="divide-y divide-line border-t border-line">
              {REPORTS.map(([k, t, d]) => (
                <li key={k} className="flex items-center gap-4 px-5 py-4">
                  <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-accent-soft text-accent-soft-fg"><FileSpreadsheet className="size-5" /></span>
                  <div className="min-w-0 flex-1"><div className="font-semibold">{t}</div><div className="text-[13px] text-muted">{d}</div></div>
                  <a href={downloadUrl(`/admin/reports/${k}.csv`)}><Button size="sm" variant="secondary" icon={Download}>CSV</Button></a>
                </li>
              ))}
            </ul>
          </Card>
          <Card>
            <CardHeader title="Safety summary" desc={`Generated ${fmtDateTime(new Date().toISOString())}`} icon={Printer} />
            {!c ? <Skeleton className="m-5 h-40" /> : (
              <div className="grid grid-cols-2 gap-3 px-5 pb-5 sm:grid-cols-4">
                {[['Registered tourists', c.tourists], ['Identity verified', c.verified], ['Active trips', c.activeTrips], ['Total incidents', c.incidents], ['Open incidents', c.openIncidents], ['Avg. response', c.avgAckMinutes != null ? `${c.avgAckMinutes} min` : '—'], ['GPS records', c.gpsRecords], ['Geo-fences', c.zones]].map(([k, v]) => (
                  <div key={k} className="rounded-xl border border-line bg-surface-2 p-3"><div className="font-display text-[22px] font-semibold tnum">{v}</div><div className="text-[12.5px] text-muted">{k}</div></div>
                ))}
                <div className="col-span-2 sm:col-span-4">
                  <div className="mb-1.5 text-[13px] font-semibold">Incidents by type</div>
                  <div className="flex flex-wrap gap-1.5">{ov.data.incidentTypes.map((t) => <Badge key={t.label}>{t.label}: {t.value}</Badge>)}</div>
                </div>
              </div>
            )}
          </Card>
        </div>
        <div className="space-y-5">
          <Card className="no-print">
            <CardHeader title="Monitoring settings" desc="Applied instantly to every tourist" icon={Settings2} />
            {!s ? <Skeleton className="m-5 h-48" /> : (
              <div className="grid gap-4 px-5 pb-5 sm:grid-cols-2">
                <Field label="Inactivity alert after (min)" hint="No movement during an active trip"><Input type="number" min={5} max={720} value={s.inactivityMinutes} onChange={(e) => setS({ ...s, inactivityMinutes: e.target.value })} /></Field>
                <Field label="SOS countdown (s)" hint="0 sends instantly"><Input type="number" min={0} max={30} value={s.sosCountdownSeconds} onChange={(e) => setS({ ...s, sosCountdownSeconds: e.target.value })} /></Field>
                <Field label="Night starts (hour)"><Input type="number" min={0} max={23} value={s.nightStartHour} onChange={(e) => setS({ ...s, nightStartHour: e.target.value })} /></Field>
                <Field label="Night ends (hour)"><Input type="number" min={0} max={23} value={s.nightEndHour} onChange={(e) => setS({ ...s, nightEndHour: e.target.value })} /></Field>
                <Field label="Nearby-incident radius (m)" className="sm:col-span-2"><Input type="number" min={200} max={10000} step={100} value={s.nearbyIncidentRadiusM} onChange={(e) => setS({ ...s, nearbyIncidentRadiusM: e.target.value })} /></Field>
                <div className="flex items-center justify-between gap-3 rounded-xl border border-line px-4 py-3 sm:col-span-2">
                  <div><div className="text-[14px] font-medium">Auto-incident on restricted zone entry</div><div className="text-[12.5px] text-muted">Raise an incident and alert the control room automatically</div></div>
                  <Switch checked={!!s.autoIncidentOnRestricted} onChange={(v) => setS({ ...s, autoIncidentOnRestricted: v })} label="Auto incident" />
                </div>
                <div className="flex justify-end sm:col-span-2"><Button icon={Save} loading={busy} onClick={save}>Save settings</Button></div>
              </div>
            )}
          </Card>
          <Card>
            <CardHeader title="Identity ledger" desc="Hash-chained identity blocks, newest first" icon={Blocks}
              action={ledger.data && <Badge tone={ledger.data.chain.valid ? 'success' : 'danger'}>{ledger.data.chain.valid ? `Valid · ${ledger.data.chain.length} blocks` : `Broken at #${ledger.data.chain.brokenAt}`}</Badge>} />
            <ul className="max-h-[420px] divide-y divide-line overflow-y-auto border-t border-line font-mono text-[12px]">
              {(ledger.data?.blocks || []).map((b) => (
                <li key={b.id} className="px-5 py-3">
                  <div className="flex items-center justify-between gap-2"><span className="font-semibold text-fg">#{b.index} · {b.event} · {b.touristId}</span><span className="text-subtle">{fmtDateTime(b.timestamp)}</span></div>
                  <div className="mt-1 truncate text-muted">hash {b.hash}</div>
                  <div className="truncate text-subtle">prev {b.prevHash}</div>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    </div>
  )
}
