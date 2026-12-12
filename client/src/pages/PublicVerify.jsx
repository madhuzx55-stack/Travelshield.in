import { useParams, useSearchParams } from 'react-router-dom'
import { motion } from 'motion/react'
import { BadgeCheck, Blocks, Phone, ShieldX } from 'lucide-react'
import { useData } from '../lib/store'
import { cn, fmtDate, fmtDateTime } from '../lib/utils'
import { Card, EASE, KV, Spinner } from '../components/ui'
import Logo from '../components/Logo'

export default function PublicVerify() {
  const { tid } = useParams()
  const [sp] = useSearchParams()
  const { data, loading, error } = useData(`/public/verify/${tid}?sig=${sp.get('sig') || ''}`)
  const ok = data?.valid
  return (
    <div className="min-h-dvh bg-bg px-4 py-8">
      <div className="mx-auto max-w-[520px]">
        <div className="mb-6 flex justify-center"><Logo sub="ID verification" /></div>
        {loading && <div className="grid h-60 place-items-center"><Spinner className="size-6" /></div>}
        {error && <Card className="p-8 text-center"><ShieldX className="mx-auto size-10 text-danger" /><div className="mt-3 font-display text-[22px] font-semibold">Not a registered TravelShield ID</div><p className="mt-1 text-muted">{error.message}</p></Card>}
        {data && (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: EASE }}>
            <Card className="overflow-hidden">
              <div className={cn('flex items-center gap-3 px-6 py-5', ok ? 'bg-success-soft' : 'bg-danger-soft')}>
                {ok ? <BadgeCheck className="size-9 text-success" /> : <ShieldX className="size-9 text-danger" />}
                <div>
                  <div className={cn('font-display text-[22px] font-semibold', ok ? 'text-success' : 'text-danger')}>{ok ? 'Verified tourist' : 'Verification failed'}</div>
                  <div className="text-[13px] text-muted">Checked {fmtDateTime(data.checkedAt)}</div>
                </div>
              </div>
              <div className="px-6 py-4">
                <div className="font-display text-[24px] font-semibold">{data.fullName}</div>
                <div className="font-mono text-[15px] font-semibold text-accent-soft-fg">{data.touristId}</div>
                <div className="mt-3 divide-y divide-line">
                  <KV k="Nationality" v={data.nationality} />
                  <KV k={data.idType || 'ID'} v={<span className="font-mono">{data.idRef}</span>} />
                  <KV k="Trip" v={data.trip ? `${data.trip.title} · ${fmtDate(data.trip.startDate, { year: undefined })} – ${fmtDate(data.trip.endDate)}` : 'No active trip'} />
                  <KV k="Blood group" v={data.bloodGroup || 'Not declared'} />
                  <KV k="Allergies" v={data.allergies || 'None declared'} />
                  {data.emergencyContact && <KV k="Emergency contact" v={`${data.emergencyContact.name} (${data.emergencyContact.relation || 'contact'}) · ${data.emergencyContact.phone}`} />}
                </div>
              </div>
              <div className="border-t border-line bg-surface-2 px-6 py-4 text-[13px]">
                <div className="grid grid-cols-3 gap-2">
                  {[['Signature', data.signature], ['Record intact', data.recordIntact], ['Ledger chain', data.chain?.valid]].map(([k, v]) => (
                    <div key={k} className={cn('rounded-lg px-2 py-1.5 text-center font-medium', v ? 'bg-success-soft text-success' : 'bg-danger-soft text-danger')}>{k}: {v ? 'OK' : 'FAIL'}</div>
                  ))}
                </div>
                {data.block && <div className="mt-3 flex items-center gap-2 truncate font-mono text-[11.5px] text-muted"><Blocks className="size-3.5 shrink-0" /> block #{data.block.index} · {data.block.hash}</div>}
              </div>
            </Card>
            <a href="tel:112" className="mt-4 flex items-center justify-center gap-2 rounded-xl bg-danger py-3 font-semibold text-white"><Phone className="size-4" /> Emergency: call 112</a>
          </motion.div>
        )}
      </div>
    </div>
  )
}
