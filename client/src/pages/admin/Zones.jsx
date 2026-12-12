import { useMemo, useState } from 'react'
import { Crosshair, Megaphone, MapPinned, Pencil, Plus, Save, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { api } from '../../lib/api'
import { useData, useTheme } from '../../lib/store'
import { cn, coords, ZONE } from '../../lib/utils'
import { Button, Card, CardHeader, Field, Input, Modal, PageHeader, Segmented, Select, Switch, Textarea } from '../../components/ui'
import { ZoneBadge } from '../../components/bits'
import MapView, { esc } from '../../components/MapView'

const EMPTY = { name: '', type: 'MODERATE', radiusM: 400, description: '', city: '', lat: null, lng: null, active: true }

export default function Zones() {
  const { theme } = useTheme()
  const list = useData('/admin/zones')
  const [city, setCity] = useState('Hyderabad')
  const [edit, setEdit] = useState(null)
  const [placing, setPlacing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [fitKey, setFitKey] = useState(0)
  const [bc, setBc] = useState(null)

  const zones = useMemo(() => (list.data || []).filter((z) => city === 'all' || z.city === city), [list.data, city])
  const cities = [...new Set((list.data || []).map((z) => z.city).filter(Boolean))]
  const shown = edit?.lat != null ? [...zones.filter((z) => z.id !== edit.id), { ...edit, id: edit.id || 'draft' }] : zones

  const pick = (lat, lng) => {
    if (!placing && !edit) return
    setEdit((e) => ({ ...(e || EMPTY), lat: +lat.toFixed(5), lng: +lng.toFixed(5) }))
    setPlacing(false)
  }
  const save = async () => {
    setBusy(true)
    try {
      const body = { ...edit, radiusM: Number(edit.radiusM) }
      const z = edit.id ? await api(`/admin/zones/${edit.id}`, { method: 'PATCH', body }) : await api('/admin/zones', { method: 'POST', body })
      list.setData((rows) => (edit.id ? rows.map((r) => (r.id === z.id ? z : r)) : [...rows, z]))
      toast.success(edit.id ? 'Zone updated' : 'Geo-fence created', { description: 'Tourists are assessed against it immediately.' })
      setEdit(null)
    } catch (e) { toast.error(e.message) } finally { setBusy(false) }
  }
  const remove = async (z) => {
    try { await api(`/admin/zones/${z.id}`, { method: 'DELETE' }); list.setData((rows) => rows.filter((r) => r.id !== z.id)); toast.success('Zone deleted') } catch (e) { toast.error(e.message) }
  }
  const toggle = async (z, active) => {
    const r = await api(`/admin/zones/${z.id}`, { method: 'PATCH', body: { active } })
    list.setData((rows) => rows.map((x) => (x.id === r.id ? r : x)))
  }
  const broadcast = async () => {
    try { const r = await api(`/admin/zones/${bc.zone.id}/broadcast`, { method: 'POST', body: { text: bc.text } }); toast.success(`Advisory sent to ${r.sent} tourist${r.sent === 1 ? '' : 's'} near ${bc.zone.name}`); setBc(null) } catch (e) { toast.error(e.message) }
  }

  const markers = shown.map((z) => ({ id: z.id, lat: z.lat, lon: z.lng, className: 'ts-dot', style: `background:${ZONE[z.type].hex}`, popup: `<b>${esc(z.name)}</b><br/>${esc(ZONE[z.type].label)} · ${z.radiusM} m`, onClick: () => setEdit(z) }))
  return (
    <div>
      <PageHeader eyebrow="Geo-fencing" title="Risk zones" desc="Virtual boundaries the risk engine checks every location against. Restricted zones raise an automatic incident when a tourist enters."
        actions={<Button icon={Plus} onClick={() => { setEdit({ ...EMPTY }); setPlacing(true) }}>New geo-fence</Button>} />
      <Segmented value={city} onChange={(v) => { setCity(v); setFitKey((k) => k + 1) }} className="mb-4" options={[{ value: 'all', label: 'All', count: (list.data || []).length }, ...cities.map((c) => ({ value: c, label: c, count: (list.data || []).filter((z) => z.city === c).length }))]} />
      <div className="grid gap-5 xl:grid-cols-[1.5fr_1fr]">
        <Card className="relative h-[640px] overflow-hidden">
          <MapView theme={theme} center={[17.4, 78.47]} zoom={11} zones={shown.filter((z) => z.active !== false)} markers={markers} onClick={pick} cursor={placing ? 'crosshair' : ''}
            fit={zones.map((z) => [z.lat, z.lng])} fitKey={`${fitKey}-${list.data?.length || 0}`} />
          {placing && <div className="absolute top-3 left-3 flex items-center gap-2 rounded-xl bg-fg px-3.5 py-2 text-[13.5px] font-medium text-bg shadow-pop"><Crosshair className="size-4" /> Click the map to place the zone centre</div>}
        </Card>
        <div className="space-y-5">
          {edit && (
            <Card className="border-accent/40">
              <CardHeader title={edit.id ? 'Edit zone' : 'New geo-fence'} icon={MapPinned} action={<Button size="sm" variant="ghost" onClick={() => { setEdit(null); setPlacing(false) }}>Cancel</Button>} />
              <div className="grid gap-3 px-5 pb-5 sm:grid-cols-2">
                <Field label="Name" className="sm:col-span-2"><Input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} placeholder="e.g. Old City lanes after 10 PM" /></Field>
                <Field label="Type"><Select value={edit.type} onChange={(e) => setEdit({ ...edit, type: e.target.value })}>{Object.entries(ZONE).map(([k, z]) => <option key={k} value={k}>{z.label}</option>)}</Select></Field>
                <Field label="Radius (m)"><Input type="number" min={50} max={20000} step={50} value={edit.radiusM} onChange={(e) => setEdit({ ...edit, radiusM: e.target.value })} /></Field>
                <Field label="City"><Input value={edit.city} onChange={(e) => setEdit({ ...edit, city: e.target.value })} /></Field>
                <Field label="Centre"><Button variant="secondary" className="w-full" icon={Crosshair} onClick={() => setPlacing(true)}>{edit.lat != null ? coords(edit.lat, edit.lng) : 'Pick on map'}</Button></Field>
                <Field label="Advisory shown to tourists" className="sm:col-span-2"><Textarea value={edit.description} onChange={(e) => setEdit({ ...edit, description: e.target.value })} className="min-h-16" /></Field>
                <div className="flex justify-end sm:col-span-2"><Button icon={Save} loading={busy} disabled={!edit.name || edit.lat == null} onClick={save}>{edit.id ? 'Save changes' : 'Create zone'}</Button></div>
              </div>
            </Card>
          )}
          <Card className="max-h-[640px] overflow-y-auto">
            <CardHeader title={`${zones.length} zones`} desc="Click a zone on the map or here to edit" icon={MapPinned} />
            <ul className="divide-y divide-line border-t border-line">
              {zones.map((z) => (
                <li key={z.id} className={cn('flex items-start gap-3 px-5 py-3.5', edit?.id === z.id && 'bg-surface-hover', z.active === false && 'opacity-55')}>
                  <span className="mt-1.5 size-3 shrink-0 rounded-full" style={{ background: ZONE[z.type].hex }} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2"><span className="text-[14px] font-semibold">{z.name}</span><ZoneBadge type={z.type} /></div>
                    <div className="mt-0.5 text-[12.5px] text-subtle">{z.city} · {z.radiusM} m radius</div>
                    {z.description && <div className="mt-1 line-clamp-2 text-[13px] text-muted">{z.description}</div>}
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      <Button size="xs" variant="secondary" icon={Pencil} onClick={() => setEdit(z)}>Edit</Button>
                      {z.type !== 'SAFE' && <Button size="xs" variant="secondary" icon={Megaphone} onClick={() => setBc({ zone: z, text: z.description })}>Broadcast advisory</Button>}
                      <Button size="xs" variant="ghost" icon={Trash2} onClick={() => remove(z)}>Delete</Button>
                    </div>
                  </div>
                  <Switch checked={z.active !== false} onChange={(v) => toggle(z, v)} label="Active" />
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
      <Modal open={!!bc} onClose={() => setBc(null)} title={`Broadcast: ${bc?.zone.name || ''}`} desc="Sent as a live alert to every tourist inside or within 2 km of this zone."
        footer={<><Button variant="ghost" onClick={() => setBc(null)}>Cancel</Button><Button icon={Megaphone} onClick={broadcast}>Send advisory</Button></>}>
        <div className="px-6 py-4"><Textarea value={bc?.text || ''} onChange={(e) => setBc({ ...bc, text: e.target.value })} /></div>
      </Modal>
    </div>
  )
}
