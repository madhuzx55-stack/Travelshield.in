import { useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { motion } from 'motion/react'
import { ArrowRight, Fingerprint, Lock, Mail, MapPinned, Radio, ShieldCheck, Siren } from 'lucide-react'
import { toast } from 'sonner'
import { api } from '../lib/api'
import { useAuth } from '../lib/store'
import { Button, EASE, Field, Input } from '../components/ui'
import Logo from '../components/Logo'

const DEMO = [
  { label: 'Tourist', who: 'Priya Sharma · Hyderabad trip', email: 'priya@travelshield.demo' },
  { label: 'Foreign tourist', who: 'Emma Clarke · UK passport', email: 'emma@travelshield.demo' },
  { label: 'Control room', who: 'Ananya Rao · Tourist admin', email: 'admin@travelshield.demo' },
]

export function AuthLayout({ children, aside }) {
  return (
    <div className="grid min-h-dvh bg-bg lg:grid-cols-[minmax(480px,1fr)_1.15fr]">
      <div className="flex flex-col px-6 py-6 sm:px-10 lg:px-14">
        <div className="flex items-center justify-between"><Logo /></div>
        <div className="flex flex-1 items-center py-10">
          <div className="mx-auto w-full max-w-[440px]">{children}</div>
        </div>
        <div className="text-[12.5px] text-subtle">Emergency? Dial <a href="tel:112" className="font-semibold text-fg">112</a> · Tourist helpline <a href="tel:1363" className="font-semibold text-fg">1363</a></div>
      </div>
      <div className="relative hidden overflow-hidden border-l border-line lg:block">{aside || <Showcase />}</div>
    </div>
  )
}

function Showcase() {
  const feats = [
    [Siren, 'One-tap SOS', 'Location, control room and family alerted in seconds'],
    [MapPinned, 'Live geo-fencing', 'Warnings when you approach restricted or risky areas'],
    [Fingerprint, 'Digital tourist ID', 'QR identity verifiable by police and hotels'],
    [Radio, 'Control room', 'Incidents tracked from report to resolution'],
  ]
  return (
    <div className="absolute inset-0 grid grid-rows-[1.25fr_1fr] gap-3 p-3">
      <div className="grid grid-cols-[1.1fr_1fr] gap-3">
        <motion.div initial={{ opacity: 0, scale: 1.04 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 1, ease: EASE }} className="relative overflow-hidden rounded-2xl">
          <img src="/img/charminar.jpg" alt="Charminar, Hyderabad" className="absolute inset-0 size-full object-cover" />
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent p-5 pt-16 text-white">
            <div className="text-[12px] font-semibold tracking-[0.1em] text-[#c8f04a] uppercase">Live · Hyderabad</div>
            <div className="mt-1 font-display text-[22px] leading-tight font-semibold">Charminar crowd zone: pickpocket advisory active</div>
          </div>
        </motion.div>
        <div className="grid grid-rows-2 gap-3">
          {[['/img/goa.jpg', 'Goa', 'Rip-current alerts on 2 beaches'], ['/img/manali.jpg', 'Manali', 'Rohtang highway: landslide watch']].map(([src, place, note], i) => (
            <motion.div key={place} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 + i * 0.1, duration: 0.8, ease: EASE }} className="relative overflow-hidden rounded-2xl">
              <img src={src} alt={place} className="absolute inset-0 size-full object-cover" />
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent p-4 pt-10 text-white">
                <div className="font-display text-[17px] font-semibold">{place}</div>
                <div className="text-[13px] text-white/80">{note}</div>
              </div>
            </motion.div>
          ))}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        {feats.map(([Icon, t, d], i) => (
          <motion.div key={t} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 + i * 0.07, duration: 0.6, ease: EASE }}
            className="flex flex-col justify-between rounded-2xl border border-line bg-surface p-5">
            <span className="grid size-10 place-items-center rounded-xl bg-accent-soft text-accent-soft-fg"><Icon className="size-5" strokeWidth={1.8} /></span>
            <div>
              <div className="font-display text-[17px] font-semibold">{t}</div>
              <div className="mt-0.5 text-[13.5px] text-muted">{d}</div>
            </div>
          </motion.div>
        ))}
      </div>
    </div>
  )
}

export default function Login() {
  const { user, signIn, meta } = useAuth()
  const nav = useNavigate()
  const loc = useLocation()
  const [form, setForm] = useState({ email: '', password: '' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  if (user) return <Navigate to={user.role === 'admin' ? '/app/admin' : '/app'} replace />

  const submit = async (e, creds = form) => {
    e?.preventDefault()
    setBusy(true)
    setError('')
    try {
      const res = await api('/auth/login', { method: 'POST', body: creds })
      await signIn(res)
      toast.success(`Welcome back, ${res.user.fullName.split(' ')[0]}`)
      if (res.user.role === 'tourist' && !res.user.kycVerified) nav('/complete-verification')
      else {
        const from = loc.state?.from || ''
        const isAdmin = res.user.role === 'admin'
        nav(isAdmin ? (from.startsWith('/app/admin') ? from : '/app/admin') : (from.startsWith('/app') && !from.startsWith('/app/admin') ? from : '/app'))
      }
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthLayout>
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: EASE }}>
        <div className="mb-1.5 text-[12px] font-semibold tracking-[0.1em] text-accent-soft-fg uppercase">Sign in</div>
        <h1 className="font-display text-[32px] leading-tight font-semibold">Travel with a safety layer that never sleeps.</h1>
        <p className="mt-2 text-[15px] text-muted">Sign in to see your live risk level, trip, digital ID and emergency tools.</p>

        <form onSubmit={submit} className="mt-8 space-y-4">
          <Field label="Email">
            <Input icon={Mail} type="email" autoComplete="email" placeholder="you@example.com" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required />
          </Field>
          <Field label="Password">
            <Input icon={Lock} type="password" autoComplete="current-password" placeholder="Your password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required />
          </Field>
          {error && <div className="rounded-xl border border-danger/30 bg-danger-soft px-3.5 py-2.5 text-[13.5px] text-danger">{error}</div>}
          <Button type="submit" size="lg" className="w-full" loading={busy} iconRight={ArrowRight}>Sign in</Button>
        </form>
        <p className="mt-5 text-center text-[14px] text-muted">New to TravelShield? <Link to="/register" className="font-semibold text-fg underline-offset-4 hover:underline">Create an account</Link></p>

        {meta?.demoLogins !== false && (
          <div className="mt-8 rounded-2xl border border-line bg-surface p-4">
            <div className="flex items-center gap-2 text-[13px] font-semibold"><ShieldCheck className="size-4 text-accent-soft-fg" /> Demo accounts <span className="font-normal text-subtle">· password Demo@1234</span></div>
            <div className="mt-3 grid gap-2">
              {DEMO.map((d) => (
                <button key={d.email} type="button" disabled={busy} onClick={() => { setForm({ email: d.email, password: 'Demo@1234' }); submit(null, { email: d.email, password: 'Demo@1234' }) }}
                  className="flex items-center justify-between gap-3 rounded-xl border border-line bg-surface-2 px-3.5 py-2.5 text-left transition-colors hover:border-line-strong hover:bg-surface-hover">
                  <span>
                    <span className="block text-[14px] font-semibold">{d.label}</span>
                    <span className="block text-[12.5px] text-muted">{d.who}</span>
                  </span>
                  <ArrowRight className="size-4 text-subtle" />
                </button>
              ))}
            </div>
          </div>
        )}
      </motion.div>
    </AuthLayout>
  )
}
