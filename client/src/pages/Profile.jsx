import { useState } from 'react'
import { HeartPulse, LocateFixed, Phone, Save, ShieldCheck, UserRound } from 'lucide-react'
import { toast } from 'sonner'
import { api } from '../lib/api'
import { useAuth } from '../lib/store'
import { fmtDateTime } from '../lib/utils'
import { Avatar, Badge, Button, Card, CardHeader, Field, Input, KV, PageHeader, Select, Switch } from '../components/ui'

export default function Profile() {
  const { user, setUser } = useAuth()
  const ec = user.emergencyContact || {}
  const [form, setForm] = useState({ name: ec.name || '', phone: ec.phone || '', relation: ec.relation || '', bloodGroup: user.bloodGroup || '', allergies: user.allergies || '' })
  const [busy, setBusy] = useState(false)
  const up = (k) => (e) => setForm({ ...form, [k]: e.target.value })

  const save = async (e) => {
    e.preventDefault()
    setBusy(true)
    try {
      const r = await api('/me', { method: 'PATCH', body: { emergencyContact: { name: form.name, phone: form.phone, relation: form.relation }, bloodGroup: form.bloodGroup, allergies: form.allergies } })
      setUser(r.user)
      toast.success('Safety profile saved')
    } catch (err) { toast.error(err.message) } finally { setBusy(false) }
  }
  const toggleTracking = async (v) => {
    try {
      const r = await api('/me', { method: 'PATCH', body: { trackingEnabled: v } })
      setUser(r.user)
      toast.success(v ? 'Location sharing on' : 'Location sharing paused')
    } catch (err) { toast.error(err.message) }
  }

  return (
    <div className="max-w-[1200px]">
      <PageHeader eyebrow="Profile & safety" title="Your safety profile" desc="Details responders see on your digital ID and that are used when an SOS is raised." />
      <div className="grid gap-5 lg:grid-cols-[1fr_1.3fr]">
        <div className="space-y-5">
          <Card className="p-5">
            <div className="flex items-center gap-4">
              <Avatar name={user.fullName} size={56} />
              <div className="min-w-0">
                <div className="font-display text-[20px] font-semibold">{user.fullName}</div>
                <div className="font-mono text-[13px] text-accent-soft-fg">{user.touristId}</div>
              </div>
              <Badge tone="success" className="ml-auto" icon={ShieldCheck}>Verified</Badge>
            </div>
            <div className="mt-4 divide-y divide-line">
              <KV k="Email" v={user.email} />
              <KV k="Mobile" v={user.phone} />
              <KV k="Nationality" v={user.nationality} />
              <KV k="Identity document" v={`${user.idType} · ${user.idRef}`} />
              <KV k="Member since" v={fmtDateTime(user.createdAt)} />
            </div>
          </Card>
          <Card className="p-5">
            <div className="flex items-start gap-4">
              <span className="grid size-10 place-items-center rounded-xl bg-sky-soft text-sky"><LocateFixed className="size-5" /></span>
              <div className="flex-1">
                <div className="font-semibold">Share live location during trips</div>
                <p className="mt-0.5 text-[13.5px] text-muted">Needed for geo-fence alerts, inactivity checks and faster SOS response. Only shared while a trip is active.</p>
              </div>
              <Switch checked={user.trackingEnabled} onChange={toggleTracking} label="Location sharing" />
            </div>
          </Card>
        </div>
        <Card>
          <CardHeader title="Emergency & medical details" desc="Shown on the back of your digital ID and sent with SOS alerts" icon={HeartPulse} />
          <form onSubmit={save} className="grid gap-4 px-5 pb-5 sm:grid-cols-2">
            <Field label="Emergency contact name"><Input icon={UserRound} value={form.name} onChange={up('name')} /></Field>
            <Field label="Relation"><Input value={form.relation} onChange={up('relation')} placeholder="e.g. Mother" /></Field>
            <Field label="Emergency contact phone" hint="With country code" className="sm:col-span-2"><Input icon={Phone} value={form.phone} onChange={up('phone')} /></Field>
            <Field label="Blood group"><Select value={form.bloodGroup} onChange={up('bloodGroup')}><option value="">Not set</option>{['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map((b) => <option key={b}>{b}</option>)}</Select></Field>
            <Field label="Allergies / conditions"><Input value={form.allergies} onChange={up('allergies')} placeholder="e.g. Penicillin, asthma" /></Field>
            <div className="flex justify-end sm:col-span-2"><Button type="submit" icon={Save} loading={busy}>Save safety profile</Button></div>
          </form>
        </Card>
      </div>
    </div>
  )
}
