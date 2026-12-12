import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowLeft, ArrowRight, Check, KeyRound, Lock, Mail, MailCheck, Phone, ShieldCheck, Smartphone, UserRound } from 'lucide-react'
import { toast } from 'sonner'
import { api } from '../lib/api'
import { useAuth } from '../lib/store'
import { cn } from '../lib/utils'
import { Button, EASE, Field, Input, Segmented } from '../components/ui'
import { AuthLayout } from './Login'

export function OtpInput({ value, onChange, autoFocus }) {
  const refs = useRef([])
  const digits = (value + '      ').slice(0, 6).split('')
  useEffect(() => { if (autoFocus) refs.current[0]?.focus() }, [autoFocus])
  const set = (i, ch) => {
    const arr = digits.map((d) => (d === ' ' ? '' : d))
    arr[i] = ch
    onChange(arr.join('').slice(0, 6))
  }
  return (
    <div className="flex gap-2" onPaste={(e) => { const t = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6); if (t) { e.preventDefault(); onChange(t); refs.current[Math.min(5, t.length)]?.focus() } }}>
      {digits.map((d, i) => (
        <input key={i} ref={(el) => { refs.current[i] = el }} inputMode="numeric" maxLength={1} value={d.trim()} aria-label={`Digit ${i + 1}`}
          onChange={(e) => { const ch = e.target.value.replace(/\D/g, '').slice(-1); set(i, ch); if (ch && i < 5) refs.current[i + 1]?.focus() }}
          onKeyDown={(e) => { if (e.key === 'Backspace' && !d.trim() && i > 0) refs.current[i - 1]?.focus() }}
          className="h-14 w-full min-w-0 rounded-xl border border-line bg-surface text-center font-mono text-[22px] font-semibold outline-none transition-[border,box-shadow] focus:border-accent focus:ring-4 focus:ring-accent/15" />
      ))}
    </div>
  )
}

function DemoCode({ label, code }) {
  if (!code) return null
  return (
    <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} className="flex items-center justify-between gap-3 rounded-xl border border-sky/30 bg-sky-soft px-3.5 py-2.5 text-[13.5px]">
      <span><span className="font-semibold">Demo delivery:</span> {label} code</span>
      <span className="font-mono text-[16px] font-semibold tracking-[0.2em]">{code}</span>
    </motion.div>
  )
}

const STEPS = ['Your details', 'Verify email', 'Verify phone']

export default function Register() {
  const { signIn, meta } = useAuth()
  const nav = useNavigate()
  const [step, setStep] = useState(0)
  const [role, setRole] = useState('tourist')
  const [form, setForm] = useState({ fullName: '', email: '', phone: '+91', password: '', adminInviteCode: '' })
  const [vid, setVid] = useState(null)
  const [codes, setCodes] = useState({})
  const [delivery, setDelivery] = useState([])
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const up = (k) => (e) => setForm({ ...form, [k]: e.target.value })

  const start = async (e) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      const r = await api('/auth/register-start', { method: 'POST', body: { ...form, role } })
      setVid(r.verificationId)
      setCodes(r.demoCodes || {})
      setDelivery(r.delivery || [])
      setForm((f) => ({ ...f, phone: r.phone }))
      setCode('')
      setStep(1)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const verify = async (e) => {
    e?.preventDefault()
    if (code.length !== 6) return setError('Enter the 6-digit code.')
    setBusy(true)
    setError('')
    try {
      if (step === 1) {
        await api('/auth/verify-email', { method: 'POST', body: { verificationId: vid, code } })
        toast.success('Email verified')
        setCode('')
        setStep(2)
      } else {
        const r = await api('/auth/verify-phone', { method: 'POST', body: { verificationId: vid, code } })
        await signIn(r)
        toast.success('Account created', { description: role === 'tourist' ? 'One last step: verify your identity for your Tourist ID.' : 'Welcome to the control room.' })
        nav(role === 'tourist' ? '/complete-verification' : '/app/admin')
      }
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const resend = async () => {
    try {
      const r = await api('/auth/resend', { method: 'POST', body: { verificationId: vid, channel: step === 1 ? 'email' : 'phone' } })
      setCodes(r.demoCodes || {})
      toast.success(r.message)
    } catch (err) {
      toast.error(err.message)
    }
  }

  const sentTo = (ch) => delivery.find((d) => d.channel === ch)

  return (
    <AuthLayout>
      <div className="mb-6 flex items-center gap-2">
        {STEPS.map((s, i) => (
          <div key={s} className="flex flex-1 items-center gap-2">
            <span className={cn('grid size-7 shrink-0 place-items-center rounded-full border text-[12px] font-semibold transition-colors', i < step ? 'border-accent bg-accent text-accent-fg' : i === step ? 'border-accent text-accent-soft-fg' : 'border-line text-subtle')}>
              {i < step ? <Check className="size-3.5" strokeWidth={3} /> : i + 1}
            </span>
            <span className={cn('hidden text-[12.5px] font-medium sm:block', i === step ? 'text-fg' : 'text-subtle')}>{s}</span>
            {i < STEPS.length - 1 && <span className="h-px flex-1 bg-line" />}
          </div>
        ))}
      </div>

      <AnimatePresence mode="wait">
        {step === 0 && (
          <motion.form key="s0" onSubmit={start} initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -12 }} transition={{ duration: 0.35, ease: EASE }}>
            <h1 className="font-display text-[30px] leading-tight font-semibold">Create your TravelShield account</h1>
            <p className="mt-2 text-[15px] text-muted">We verify your email and phone so alerts always reach you.</p>
            <div className="mt-6 space-y-4">
              <Segmented value={role} onChange={setRole} options={[{ value: 'tourist', label: 'Tourist' }, { value: 'admin', label: 'Tourist admin (control room)' }]} />
              <Field label="Full name" required><Input icon={UserRound} value={form.fullName} onChange={up('fullName')} placeholder="As on your ID" required /></Field>
              <Field label="Email" required><Input icon={Mail} type="email" value={form.email} onChange={up('email')} placeholder="you@example.com" required /></Field>
              <Field label="Mobile number" hint="With country code, e.g. +919876543210" required><Input icon={Phone} value={form.phone} onChange={up('phone')} required /></Field>
              <Field label="Password" hint="At least 8 characters" required><Input icon={Lock} type="password" value={form.password} onChange={up('password')} minLength={8} required /></Field>
              {role === 'admin' && (
                <Field label="Administrator invitation code" hint={meta?.adminInviteHint ? `Demo code: ${meta.adminInviteHint}` : 'Issued by the tourism department'} required>
                  <Input icon={KeyRound} value={form.adminInviteCode} onChange={up('adminInviteCode')} required />
                </Field>
              )}
              {error && <div className="rounded-xl border border-danger/30 bg-danger-soft px-3.5 py-2.5 text-[13.5px] text-danger">{error}</div>}
              <Button type="submit" size="lg" className="w-full" loading={busy} iconRight={ArrowRight}>Send verification codes</Button>
            </div>
            <p className="mt-5 text-center text-[14px] text-muted">Already registered? <Link to="/login" className="font-semibold text-fg hover:underline">Sign in</Link></p>
          </motion.form>
        )}
        {step > 0 && (
          <motion.form key={`s${step}`} onSubmit={verify} initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -12 }} transition={{ duration: 0.35, ease: EASE }}>
            <span className="grid size-12 place-items-center rounded-2xl bg-accent-soft text-accent-soft-fg">{step === 1 ? <MailCheck className="size-6" /> : <Smartphone className="size-6" />}</span>
            <h1 className="mt-4 font-display text-[28px] leading-tight font-semibold">{step === 1 ? 'Check your email' : 'Verify your phone'}</h1>
            <p className="mt-2 text-[15px] text-muted">
              Enter the 6-digit code sent to <span className="font-semibold text-fg">{step === 1 ? form.email : form.phone}</span>
              {sentTo(step === 1 ? 'email' : 'sms')?.status === 'demo' && ' (demo delivery, shown below)'}.
            </p>
            <div className="mt-6 space-y-4">
              <DemoCode label={step === 1 ? 'email' : 'SMS'} code={step === 1 ? codes.email : codes.phone} />
              <OtpInput value={code} onChange={setCode} autoFocus />
              {error && <div className="rounded-xl border border-danger/30 bg-danger-soft px-3.5 py-2.5 text-[13.5px] text-danger">{error}</div>}
              <Button type="submit" size="lg" className="w-full" loading={busy} icon={ShieldCheck}>{step === 1 ? 'Verify email' : 'Verify phone & create account'}</Button>
              <div className="flex items-center justify-between text-[13.5px]">
                <button type="button" onClick={() => { setStep(0); setError('') }} className="inline-flex items-center gap-1.5 text-muted hover:text-fg"><ArrowLeft className="size-4" /> Edit details</button>
                <button type="button" onClick={resend} className="font-medium text-accent-soft-fg hover:underline">Resend code</button>
              </div>
            </div>
          </motion.form>
        )}
      </AnimatePresence>
    </AuthLayout>
  )
}
