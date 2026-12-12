import { useState } from 'react'
import { motion } from 'motion/react'
import { BadgeCheck, Blocks, Droplet, ExternalLink, HeartPulse, Link2, Printer, QrCode, RotateCw, ShieldCheck, UserRound } from 'lucide-react'
import { useData } from '../lib/store'
import { cn, fmtDate, fmtDateTime } from '../lib/utils'
import { Badge, Button, Card, CardHeader, EASE, KV, PageHeader, Skeleton } from '../components/ui'
import { Mark } from '../components/Logo'

function Face({ children, back }) {
  return (
    <div className={cn('absolute inset-0 overflow-hidden rounded-[22px] border border-line bg-surface shadow-pop [backface-visibility:hidden]', back && '[transform:rotateY(180deg)]')}>
      {children}
    </div>
  )
}

export function IdCard({ id }) {
  const [flip, setFlip] = useState(false)
  return (
    <div className="mx-auto w-full max-w-[560px]">
      <div className="relative aspect-[1.6/1] [perspective:1400px]">
        <motion.div animate={{ rotateY: flip ? 180 : 0 }} transition={{ duration: 0.8, ease: EASE }} className="relative size-full [transform-style:preserve-3d]">
          <Face>
            <div className="flex h-[22%] items-center justify-between bg-fg px-5 text-bg">
              <div className="flex items-center gap-2.5"><Mark size={30} className="bg-bg text-fg" /><div className="leading-tight"><div className="text-[13px] font-semibold">TravelShield</div><div className="text-[10px] tracking-[0.14em] uppercase opacity-70">Tourist Digital ID</div></div></div>
              <span className={cn('rounded-full px-2.5 py-1 text-[11px] font-bold', id.status === 'VERIFIED' ? 'bg-accent text-accent-fg' : 'bg-danger text-white')}>{id.status}</span>
            </div>
            <div className="grid h-[78%] grid-cols-[1fr_auto] gap-4 p-5">
              <div className="flex min-w-0 flex-col justify-between">
                <div>
                  <div className="font-display text-[22px] leading-tight font-semibold">{id.fullName}</div>
                  <div className="mt-1 font-mono text-[16px] font-semibold tracking-wide text-accent-soft-fg">{id.touristId}</div>
                </div>
                <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-[12.5px]">
                  <div><div className="text-subtle">Nationality</div><div className="font-medium">{id.nationality || '—'}</div></div>
                  <div><div className="text-subtle">{id.idType || 'ID'}</div><div className="truncate font-mono font-medium">{id.idRef || '—'}</div></div>
                  <div><div className="text-subtle">Valid</div><div className="font-medium">{id.validFrom ? `${fmtDate(id.validFrom, { year: undefined })} – ${fmtDate(id.validTo)}` : 'No active trip'}</div></div>
                  <div><div className="text-subtle">Age · Blood</div><div className="font-medium">{id.age || '—'} · {id.bloodGroup || '—'}</div></div>
                </div>
              </div>
              <div className="flex flex-col items-center justify-center gap-1.5">
                <img src={id.qr} alt="Verification QR code" className="size-[132px] rounded-xl border border-line bg-white p-1.5" />
                <span className="text-[10.5px] text-subtle">Scan to verify</span>
              </div>
            </div>
          </Face>
          <Face back>
            <div className="flex h-full flex-col justify-between p-5">
              <div>
                <div className="text-[11px] font-semibold tracking-[0.12em] text-subtle uppercase">Emergency information</div>
                <div className="mt-3 grid grid-cols-2 gap-3 text-[13.5px]">
                  <div><div className="text-subtle">Emergency contact</div><div className="font-semibold">{id.emergencyContact?.name || '—'}</div><div className="font-mono text-[12.5px]">{id.emergencyContact?.phone}</div></div>
                  <div><div className="text-subtle">Blood group</div><div className="font-semibold">{id.bloodGroup || 'Not set'}</div></div>
                  <div><div className="text-subtle">Allergies</div><div className="font-semibold">{id.allergies || 'None declared'}</div></div>
                  <div><div className="text-subtle">Trip</div><div className="font-semibold">{id.trip ? `${id.trip.title} (${id.trip.tripCode})` : '—'}</div></div>
                </div>
              </div>
              <div className="rounded-xl border border-line bg-surface-2 p-3 font-mono text-[10.5px] leading-relaxed text-muted">
                <div className="flex items-center gap-1.5 text-fg"><Blocks className="size-3.5" /> Ledger block #{id.block?.index} · {id.block?.event}</div>
                <div className="truncate">hash {id.block?.hash}</div>
                <div className="truncate">prev {id.block?.prevHash}</div>
              </div>
            </div>
          </Face>
        </motion.div>
      </div>
      <div className="no-print mt-4 flex flex-wrap justify-center gap-2">
        <Button variant="secondary" icon={RotateCw} onClick={() => setFlip((f) => !f)}>{flip ? 'Show front' : 'Show emergency side'}</Button>
        <Button variant="secondary" icon={Printer} onClick={() => window.print()}>Print ID</Button>
        <a href={id.verifyUrl} target="_blank" rel="noreferrer"><Button variant="ghost" icon={ExternalLink}>Open verification page</Button></a>
      </div>
    </div>
  )
}

export default function Identity() {
  const { data: id, loading, error } = useData('/identity')
  if (loading) return <div className="grid gap-5 xl:grid-cols-[1.2fr_1fr]"><Skeleton className="h-[380px]" /><Skeleton className="h-[380px]" /></div>
  if (error) return <Card className="p-8 text-center text-muted">{error.message}</Card>
  return (
    <div>
      <PageHeader eyebrow="Digital identity" title="Tourist digital identity" desc="Your verified digital ID with a unique number and QR code. Police, hotels and responders can scan it to confirm who you are and reach your emergency contact." />
      <div className="grid gap-5 xl:grid-cols-[1.25fr_1fr]">
        <Card className="bg-grid p-6 sm:p-10">
          <IdCard id={id} />
          <div className="mx-auto mt-8 grid max-w-[560px] gap-3 sm:grid-cols-3">
            {[['Valid for trip', id.trip ? `${id.trip.title}` : 'No active trip', id.trip?.tripCode], ['Emergency contact', id.emergencyContact?.name || 'Not set', id.emergencyContact?.phone], ['Ledger block', `#${id.block?.index} · ${id.block?.event}`, id.block?.hash?.slice(0, 18) + '…']].map(([k, v, s2]) => (
              <div key={k} className="rounded-xl border border-line bg-surface p-3.5">
                <div className="text-[12px] text-subtle">{k}</div>
                <div className="mt-0.5 truncate text-[14px] font-semibold">{v}</div>
                {s2 && <div className="truncate font-mono text-[11.5px] text-muted">{s2}</div>}
              </div>
            ))}
          </div>
          <div className="mx-auto mt-3 max-w-[560px] rounded-xl border border-line bg-surface p-4 text-[13.5px] text-muted">
            <span className="font-semibold text-fg">Where to use it:</span> hotel check-in, police and tourist help desks, hospital admission and group trip roll-calls. The QR works on any phone camera; no app needed.
          </div>
        </Card>
        <div className="space-y-5">
          <Card>
            <CardHeader title="Verification status" icon={BadgeCheck} action={<Badge tone={id.status === 'VERIFIED' ? 'success' : 'danger'} dot>{id.status}</Badge>} />
            <div className="divide-y divide-line px-5 pb-3">
              <KV k="Tourist ID" v={<span className="font-mono">{id.touristId}</span>} />
              <KV k="Issued" v={fmtDateTime(id.issuedAt)} />
              <KV k="Identity document" v={`${id.idType} · ${id.idRef}`} />
              <KV k="Mobile" v={id.phone} />
              <KV k="Record matches ledger" v={id.status === 'VERIFIED' ? 'Yes' : 'No: record changed after issue'} />
            </div>
          </Card>
          <Card>
            <CardHeader title="Identity ledger" desc="Tamper-evident hash chain (blockchain-style). Each block links to the previous block's hash." icon={Blocks}
              action={<Badge tone={id.chain.valid ? 'success' : 'danger'}>{id.chain.valid ? `Chain valid · ${id.chain.length} blocks` : `Broken at #${id.chain.brokenAt}`}</Badge>} />
            <div className="px-5 pb-5">
              <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
                {[Math.max(0, (id.block?.index || 0) - 2), Math.max(0, (id.block?.index || 0) - 1), id.block?.index].filter((v, i, a) => a.indexOf(v) === i).map((n) => (
                  <div key={n} className={cn('shrink-0 rounded-xl border px-3 py-2 font-mono text-[12px]', n === id.block?.index ? 'border-accent bg-accent-soft text-accent-soft-fg' : 'border-line bg-surface-2 text-muted')}>
                    <div className="font-semibold">#{n}</div>
                    <div>{n === id.block?.index ? id.block.hash.slice(0, 10) : '…'}</div>
                  </div>
                ))}
                <Link2 className="size-4 shrink-0 text-subtle" />
                <div className="shrink-0 rounded-xl border border-dashed border-line px-3 py-2 font-mono text-[12px] text-subtle">head<br />{id.chain.head?.slice(0, 10)}</div>
              </div>
              <p className="mt-3 text-[13px] text-muted">Only a SHA-256 fingerprint of your identity is written to the ledger, never your Aadhaar or passport number.</p>
            </div>
          </Card>
          <Card>
            <CardHeader title="How the QR check works" icon={QrCode} />
            <ol className="space-y-3 px-5 pb-5 text-[14px]">
              {[[ShieldCheck, 'The QR opens a signed verification link for your Tourist ID.'], [Blocks, 'TravelShield re-computes your record hash and checks it against the ledger.'], [UserRound, 'The verifier sees your name, nationality and trip, nothing private.'], [HeartPulse, 'Responders get blood group, allergies and a masked emergency contact.'], [Droplet, 'A forged or edited ID fails the check instantly.']].map(([Icon, t], i) => (
                <li key={i} className="flex gap-3"><span className="grid size-8 shrink-0 place-items-center rounded-lg border border-line bg-surface-2 text-muted"><Icon className="size-4" /></span><span className="pt-1 text-muted">{t}</span></li>
              ))}
            </ol>
          </Card>
        </div>
      </div>
    </div>
  )
}
