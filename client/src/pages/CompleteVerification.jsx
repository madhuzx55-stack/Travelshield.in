import { useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { motion } from 'motion/react'
import { ArrowRight, BadgeCheck, Blocks, CalendarDays, CreditCard, Globe, LogOut, Phone, UserRound } from 'lucide-react'
import { toast } from 'sonner'
import { api } from '../lib/api'
import { useAuth } from '../lib/store'
import { aadhaarValid, cn } from '../lib/utils'
import { Button, EASE, Field, Input, Segmented, Spinner } from '../components/ui'
import { AuthLayout } from './Login'

const fmtAadhaar = (v) => v.replace(/\D/g, '').slice(0, 12).replace(/(\d{4})(?=\d)/g, '$1 ')

function Minted({ result, onDone }) {
  const u = result.user
  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: EASE }}>
      <span className="grid size-12 place-items-center rounded-2xl bg-success-soft text-success"><BadgeCheck className="size-6" /></span>
      <h1 className="mt-4 font-display text-[28px] font-semibold">Your Tourist Digital ID is ready</h1>
      <p className="mt-2 text-[15px] text-muted">Your identity record was hashed and written to the TravelShield identity ledger.</p>
      <motion.div initial={{ rotateX: 50, opacity: 0 }} animate={{ rotateX: 0, opacity: 1 }} transition={{ delay: 0.15, duration: 0.8, ease: EASE }} style={{ transformPerspective: 900 }}
        className="mt-6 overflow-hidden rounded-2xl border border-line bg-surface">
        <div className="flex items-center justify-between bg-fg px-5 py-3 text-bg">
          <span className="text-[12px] font-semibold tracking-[0.12em] uppercase">Tourist Digital ID</span>
          <span className="rounded-full bg-accent px-2 py-0.5 text-[11px] font-bold text-accent-fg">VERIFIED</span>
        </div>
        <div className="p-5">
          <div className="font-display text-[20px] font-semibold">{u.fullName}</div>
          <div className="mt-1 font-mono text-[18px] font-semibold tracking-wide text-accent-soft-fg">{u.touristId}</div>
          <div className="mt-3 grid grid-cols-2 gap-3 text-[13.5px]">
            <div><div className="text-subtle">Nationality</div><div className="font-medium">{u.nationality}</div></div>
            <div><div className="text-subtle">{u.idType}</div><div className="font-mono font-medium">{u.idRef}</div></div>
          </div>
        </div>
        <div className="border-t border-line bg-surface-2 px-5 py-3 font-mono text-[11.5px] text-muted">
          <div className="flex items-center gap-2"><Blocks className="size-3.5" /> Block #{result.block.index} · {result.block.event}</div>
          <div className="mt-1 truncate">hash {result.block.hash}</div>
          <div className="truncate">prev {result.block.prevHash}</div>
        </div>
      </motion.div>
      <Button size="lg" className="mt-6 w-full" iconRight={ArrowRight} onClick={onDone}>Go to my safety dashboard</Button>
    </motion.div>
  )
}

export default function CompleteVerification() {
  const { user, loading, refresh, signOut } = useAuth()
  const nav = useNavigate()
  const [kind, setKind] = useState('indian')
  const [form, setForm] = useState({ fullName: user?.fullName || '', age: '', mobile: user?.phone || '', aadhaar: '', nationality: '', idRef: '' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState(null)

  if (loading) return <div className="grid min-h-dvh place-items-center"><Spinner className="size-6" /></div>
  if (!user) return <Navigate to="/login" replace />
  if (user.role === 'admin') return <Navigate to="/app/admin" replace />
  if (user.kycVerified && !result) return <Navigate to="/app" replace />

  const digits = form.aadhaar.replace(/\D/g, '')
  const aadhaarState = digits.length < 12 ? null : aadhaarValid(digits)
  const up = (k) => (e) => setForm({ ...form, [k]: e.target.value })

  const submit = async (e) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      const body = kind === 'indian'
        ? { fullName: form.fullName, age: form.age, mobile: form.mobile, aadhaar: digits, nationality: 'Indian' }
        : { fullName: form.fullName, age: form.age, mobile: form.mobile, nationality: form.nationality, idType: 'Passport', idRef: form.idRef }
      const r = await api('/auth/complete-verification', { method: 'POST', body })
      setResult(r)
      toast.success('Identity verified')
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthLayout>
      {result ? <Minted result={result} onDone={async () => { await refresh(); nav('/app') }} /> : (
        <motion.form onSubmit={submit} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45, ease: EASE }}>
          <div className="mb-1.5 text-[12px] font-semibold tracking-[0.1em] text-accent-soft-fg uppercase">Step 2 of 2</div>
          <h1 className="font-display text-[30px] leading-tight font-semibold">Complete verification</h1>
          <p className="mt-2 text-[15px] text-muted">We need a few details to verify your identity and issue your Tourist Digital ID.</p>
          <div className="mt-6 space-y-4">
            <Segmented value={kind} onChange={setKind} options={[{ value: 'indian', label: 'Indian citizen' }, { value: 'foreign', label: 'Foreign national' }]} />
            <Field label="Full name" required><Input icon={UserRound} value={form.fullName} onChange={up('fullName')} placeholder="As on your ID" required /></Field>
            <div className="grid grid-cols-[110px_1fr] gap-3">
              <Field label="Age" required><Input icon={CalendarDays} type="number" min={5} max={110} value={form.age} onChange={up('age')} required /></Field>
              <Field label="Mobile number" required><Input icon={Phone} value={form.mobile} onChange={up('mobile')} required /></Field>
            </div>
            {kind === 'indian' ? (
              <Field label="Aadhaar number" required hint="Only the last 4 digits are stored; the full number is kept as a one-way hash."
                error={aadhaarState === false ? 'This is not a valid Aadhaar number (checksum failed).' : ''}>
                <Input icon={CreditCard} inputMode="numeric" value={form.aadhaar} onChange={(e) => setForm({ ...form, aadhaar: fmtAadhaar(e.target.value) })} placeholder="XXXX XXXX XXXX" required
                  className={cn('font-mono tracking-wider', aadhaarState === true && 'border-success')} suffix={aadhaarState === true ? <BadgeCheck className="size-5 text-success" /> : null} />
              </Field>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                <Field label="Nationality" required><Input icon={Globe} value={form.nationality} onChange={up('nationality')} placeholder="e.g. British" required /></Field>
                <Field label="Passport number" required><Input icon={CreditCard} value={form.idRef} onChange={(e) => setForm({ ...form, idRef: e.target.value.toUpperCase() })} placeholder="e.g. 533380006" required className="font-mono" /></Field>
              </div>
            )}
            {error && <div className="rounded-xl border border-danger/30 bg-danger-soft px-3.5 py-2.5 text-[13.5px] text-danger">{error}</div>}
            <Button type="submit" size="lg" className="w-full" loading={busy} iconRight={ArrowRight} disabled={kind === 'indian' && aadhaarState === false}>Verify &amp; continue</Button>
            <button type="button" onClick={async () => { await signOut(); nav('/login') }} className="mx-auto flex items-center gap-1.5 text-[13.5px] text-muted hover:text-fg"><LogOut className="size-4" /> Sign out</button>
          </div>
        </motion.form>
      )}
    </AuthLayout>
  )
}
