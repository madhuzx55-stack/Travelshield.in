import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Bell, CheckCheck, Fingerprint, Map, MessageSquare, Navigation, ShieldAlert, Timer } from 'lucide-react'
import { useLive } from '../lib/store'
import { ago, cn, fmtDateTime } from '../lib/utils'
import { Button, Card, Empty, PageHeader, Segmented, stagger } from '../components/ui'
import { motion } from 'motion/react'

const ICON = { incident: ShieldAlert, geofence: Map, identity: Fingerprint, trip: Navigation, inactivity: Timer, checkin: Timer, message: MessageSquare, advisory: Bell }
const TONE = { incident: 'text-danger bg-danger-soft', geofence: 'text-warning bg-warning-soft', inactivity: 'text-warning bg-warning-soft', checkin: 'text-warning bg-warning-soft' }

export default function Notifications() {
  const { notifs, markRead, unread } = useLive()
  const [f, setF] = useState('all')
  const nav = useNavigate()
  const list = notifs.filter((n) => f === 'all' || (f === 'unread' ? !n.read : n.kind === f))
  return (
    <div className="max-w-[1100px]">
      <PageHeader eyebrow="Notifications" title="Alerts & updates" desc="Geo-fence warnings, incident updates, control room messages and trip events, live." actions={<Button variant="secondary" icon={CheckCheck} onClick={() => markRead()} disabled={!unread}>Mark all read</Button>} />
      <Segmented value={f} onChange={setF} className="mb-4" options={[{ value: 'all', label: 'All', count: notifs.length }, { value: 'unread', label: 'Unread', count: unread }, { value: 'incident', label: 'Incidents' }, { value: 'geofence', label: 'Geo-fence' }, { value: 'trip', label: 'Trips' }]} />
      <Card className="overflow-hidden">
        {list.length === 0 && <Empty icon={Bell} title="Nothing here" desc="New alerts appear instantly while you are signed in." />}
        {list.map((n, i) => {
          const Icon = ICON[n.kind] || Bell
          return (
            <motion.button {...stagger(i, 0.02)} key={n.id} onClick={() => { markRead([n.id]); if (n.link) nav(n.link) }} className="flex w-full items-start gap-4 border-b border-line px-5 py-4 text-left last:border-0 hover:bg-surface-hover">
              <span className={cn('grid size-10 shrink-0 place-items-center rounded-xl', TONE[n.kind] || 'bg-accent-soft text-accent-soft-fg')}><Icon className="size-[18px]" /></span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2"><span className="text-[14.5px] font-semibold">{n.title}</span>{!n.read && <span className="size-2 rounded-full bg-accent" />}</span>
                {n.body && <span className="mt-0.5 block text-[14px] text-muted">{n.body}</span>}
              </span>
              <span className="shrink-0 text-right text-[12.5px] text-subtle"><span className="block">{ago(n.createdAt)}</span><span className="hidden sm:block">{fmtDateTime(n.createdAt)}</span></span>
            </motion.button>
          )
        })}
      </Card>
    </div>
  )
}
