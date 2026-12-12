import { forwardRef, useEffect, useId, useRef, useState } from 'react'
import { AnimatePresence, animate, motion, useInView } from 'motion/react'
import { Check, ChevronDown, X } from 'lucide-react'
import { cn, initials as toInitials } from '../lib/utils'

export const EASE = [0.16, 1, 0.3, 1]

/* ---------- Button ---------- */
const BTN = {
  primary: 'bg-accent text-accent-fg hover:bg-accent-hover shadow-[inset_0_1px_0_rgb(255_255_255/0.2),0_1px_2px_rgb(0_0_0/0.15)]',
  secondary: 'bg-surface text-fg border border-line hover:bg-surface-hover hover:border-line-strong shadow-xs',
  ghost: 'text-muted hover:text-fg hover:bg-surface-hover',
  dark: 'bg-fg text-bg hover:opacity-90',
  danger: 'bg-danger text-white hover:opacity-90',
  'danger-soft': 'bg-danger-soft text-danger hover:brightness-110',
  soft: 'bg-accent-soft text-accent-soft-fg hover:brightness-110',
}
const SIZE = {
  xs: 'h-7 px-2.5 text-[12.5px] gap-1.5 rounded-md',
  sm: 'h-8 px-3 text-[13px] gap-1.5 rounded-lg',
  md: 'h-10 px-4 text-[14px] gap-2 rounded-xl',
  lg: 'h-12 px-5 text-[15px] gap-2 rounded-xl',
}
export const Button = forwardRef(function Button({ variant = 'primary', size = 'md', className, icon: Icon, iconRight: IconR, loading, children, ...p }, ref) {
  return (
    <motion.button ref={ref} whileTap={{ scale: 0.97 }} transition={{ type: 'spring', stiffness: 600, damping: 30 }}
      className={cn('inline-flex shrink-0 select-none items-center justify-center font-medium whitespace-nowrap transition-colors duration-150 disabled:pointer-events-none disabled:opacity-50', BTN[variant], SIZE[size], className)}
      disabled={loading || p.disabled} {...p}>
      {loading ? <Spinner className="size-4" /> : Icon && <Icon className={size === 'lg' ? 'size-[18px]' : 'size-4'} strokeWidth={2} />}
      {children}
      {IconR && <IconR className="size-4" strokeWidth={2} />}
    </motion.button>
  )
})
export const Spinner = ({ className }) => (
  <svg className={cn('animate-spin', className)} viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.25" strokeWidth="3" /><path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" /></svg>
)

export function IconButton({ icon: Icon, label, className, size = 'md', ...p }) {
  return (
    <button aria-label={label} title={label} className={cn('inline-grid place-items-center rounded-lg text-muted transition-colors hover:bg-surface-hover hover:text-fg', size === 'sm' ? 'size-8' : 'size-9', className)} {...p}>
      <Icon className="size-[18px]" strokeWidth={1.8} />
    </button>
  )
}

/* ---------- Badge ---------- */
const TONE = {
  neutral: 'bg-surface-2 text-muted border-line',
  accent: 'bg-accent-soft text-accent-soft-fg border-transparent',
  amber: 'bg-amber-soft text-amber border-transparent',
  success: 'bg-success-soft text-success border-transparent',
  warning: 'bg-warning-soft text-warning border-transparent',
  danger: 'bg-danger-soft text-danger border-transparent',
  info: 'bg-info-soft text-info border-transparent',
}
export function Badge({ tone = 'neutral', dot, icon: Icon, className, children }) {
  return (
    <span className={cn('inline-flex h-6 items-center gap-1.5 rounded-full border px-2.5 text-[12px] font-medium whitespace-nowrap', TONE[tone], className)}>
      {dot && <span className="size-1.5 rounded-full bg-current" />}
      {Icon && <Icon className="size-3.5" strokeWidth={2} />}
      {children}
    </span>
  )
}

/* ---------- Card ---------- */
export function Card({ className, children, ...p }) {
  return <div className={cn('min-w-0 rounded-2xl border border-line bg-surface shadow-xs', className)} {...p}>{children}</div>
}
export function CardHeader({ title, desc, action, className, icon: Icon }) {
  return (
    <div className={cn('flex flex-wrap items-start justify-between gap-x-4 gap-y-2 px-5 pt-5 pb-3', className)}>
      <div className="flex min-w-0 flex-1 basis-56 items-start gap-3">
        {Icon && <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg border border-line bg-surface-2 text-muted"><Icon className="size-4" strokeWidth={1.8} /></span>}
        <div className="min-w-0">
          <h3 className="text-[15px] font-semibold tracking-[-0.01em]">{title}</h3>
          {desc && <p className="mt-0.5 text-[13.5px] text-muted">{desc}</p>}
        </div>
      </div>
      {action}
    </div>
  )
}

/* ---------- Inputs ---------- */
const FIELD = 'w-full rounded-xl border border-line bg-surface px-3.5 text-[14.5px] text-fg shadow-xs transition-[border,box-shadow] outline-none placeholder:text-subtle hover:border-line-strong focus:border-accent focus:ring-4 focus:ring-accent/15 disabled:opacity-60'
export const Input = forwardRef(function Input({ icon: Icon, className, wrapClass, suffix, ...p }, ref) {
  return (
    <div className={cn('group relative flex items-center', wrapClass)}>
      {Icon && <Icon className="pointer-events-none absolute left-3.5 size-4 text-subtle transition-colors group-focus-within:text-fg" strokeWidth={1.9} />}
      <input ref={ref} className={cn(FIELD, 'h-11', Icon && 'pl-10', suffix && 'pr-12', className)} {...p} />
      {suffix && <div className="absolute right-2.5">{suffix}</div>}
    </div>
  )
})
export function Textarea({ className, ...p }) {
  return <textarea className={cn(FIELD, 'min-h-24 py-2.5', className)} {...p} />
}
export function Select({ className, children, ...p }) {
  return (
    <div className="relative">
      <select className={cn(FIELD, 'h-11 appearance-none pr-10', className)} {...p}>{children}</select>
      <ChevronDown className="pointer-events-none absolute top-1/2 right-3.5 size-4 -translate-y-1/2 text-subtle" />
    </div>
  )
}
export function Field({ label, hint, error, children, className, required }) {
  const id = useId()
  return (
    <label htmlFor={id} className={cn('block', className)}>
      <span className="mb-1.5 block text-[13.5px] font-medium">{label}{required && <span className="ml-0.5 text-danger">*</span>}</span>
      {children}
      {error ? <span className="mt-1.5 block text-[12.5px] text-danger">{error}</span> : hint && <span className="mt-1.5 block text-[12.5px] text-subtle">{hint}</span>}
    </label>
  )
}
export function Switch({ checked, onChange, label, disabled }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} disabled={disabled} onClick={() => onChange(!checked)}
      className={cn('relative h-6 w-10 shrink-0 rounded-full transition-colors duration-200 disabled:opacity-50', checked ? 'bg-accent' : 'bg-line-strong')}>
      <motion.span layout transition={{ type: 'spring', stiffness: 700, damping: 35 }} className={cn('absolute top-1 size-4 rounded-full bg-white shadow-sm', checked ? 'right-1' : 'left-1')} />
    </button>
  )
}
export function Checkbox({ checked, onChange, label, desc, className }) {
  return (
    <button type="button" role="checkbox" aria-checked={checked} onClick={() => onChange(!checked)} className={cn('flex items-start gap-3 text-left text-[14px]', className)}>
      <span className={cn('mt-0.5 grid size-[18px] shrink-0 place-items-center rounded-[5px] border transition-all', checked ? 'border-accent bg-accent text-accent-fg' : 'border-line-strong bg-surface')}>
        <AnimatePresence>{checked && <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }}><Check className="size-3" strokeWidth={3.5} /></motion.span>}</AnimatePresence>
      </span>
      <span>
        <span className="block">{label}</span>
        {desc && <span className="mt-0.5 block text-[12.5px] text-muted">{desc}</span>}
      </span>
    </button>
  )
}
/* pill toggle chips (multi-select) */
export function Chips({ options, value = [], onChange, single }) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((o) => {
        const v = o.value ?? o
        const on = single ? value === v : value.includes(v)
        return (
          <motion.button type="button" key={v} whileTap={{ scale: 0.95 }} onClick={() => onChange(single ? v : on ? value.filter((x) => x !== v) : [...value, v])}
            className={cn('inline-flex h-9 items-center gap-2 rounded-full border px-3.5 text-[13.5px] font-medium transition-colors', on ? 'border-accent bg-accent-soft text-accent-soft-fg' : 'border-line bg-surface text-muted hover:border-line-strong hover:text-fg')}>
            {o.dot && <span className="size-2 rounded-full" style={{ background: o.dot }} />}
            {o.label ?? o}
            {on && !single && <Check className="size-3.5" strokeWidth={2.6} />}
          </motion.button>
        )
      })}
    </div>
  )
}

/* ---------- Segmented / Tabs ---------- */
export function Segmented({ value, onChange, options, className, size = 'md' }) {
  const id = useId()
  return (
    <div className={cn('no-scrollbar inline-flex max-w-full overflow-x-auto rounded-xl border border-line bg-surface-2 p-1 [&>button]:shrink-0', className)}>
      {options.map((o) => {
        const v = o.value ?? o
        const active = v === value
        return (
          <button key={v} type="button" onClick={() => onChange(v)} className={cn('relative flex items-center gap-1.5 rounded-lg px-3 font-medium transition-colors', size === 'sm' ? 'h-7 text-[12.5px]' : 'h-8 text-[13.5px]', active ? 'text-fg' : 'text-muted hover:text-fg')}>
            {active && <motion.span layoutId={`seg-${id}`} transition={{ type: 'spring', stiffness: 500, damping: 38 }} className="absolute inset-0 rounded-lg border border-line bg-surface shadow-xs" />}
            {o.icon && <o.icon className="relative size-3.5" />}
            <span className="relative">{o.label ?? o}</span>
            {o.count != null && <span className="relative text-[11.5px] text-subtle tnum">{o.count}</span>}
          </button>
        )
      })}
    </div>
  )
}
export function Tabs({ value, onChange, options, className }) {
  const id = useId()
  return (
    <div className={cn('no-scrollbar flex gap-1 overflow-x-auto border-b border-line', className)}>
      {options.map((o) => {
        const v = o.value ?? o
        const active = v === value
        return (
          <button key={v} type="button" onClick={() => onChange(v)} className={cn('relative -mb-px flex h-11 shrink-0 items-center gap-2 px-3 text-[14px] font-medium transition-colors', active ? 'text-fg' : 'text-muted hover:text-fg')}>
            {o.label ?? o}
            {o.count != null && <span className={cn('rounded-full px-1.5 text-[11.5px] tnum', active ? 'bg-fg text-bg' : 'bg-surface-2 text-muted')}>{o.count}</span>}
            {active && <motion.span layoutId={`tab-${id}`} className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-accent" transition={{ type: 'spring', stiffness: 500, damping: 40 }} />}
          </button>
        )
      })}
    </div>
  )
}

/* ---------- Avatar ---------- */
const AV = ['#0d9467', '#c98a06', '#2a7fd4', '#3d8a8a', '#7a6a3a', '#5b6b7a', '#2f8f5b', '#8a5a2b']
export function Avatar({ name = '?', size = 36, className, online, src }) {
  const ini = toInitials(name)
  const c = AV[(ini.charCodeAt(0) + (ini.charCodeAt(1) || 0)) % AV.length]
  return (
    <span className={cn('relative inline-block shrink-0', className)} style={{ width: size, height: size }}>
      {src ? <img src={src} alt="" className="size-full rounded-full object-cover" /> : (
        <span className="grid size-full place-items-center rounded-full font-semibold text-white" style={{ fontSize: size * 0.36, background: `linear-gradient(140deg, ${c}, color-mix(in oklab, ${c} 62%, #000))` }}>{ini}</span>
      )}
      {online != null && <span className={cn('absolute right-0 bottom-0 size-[30%] min-h-2.5 min-w-2.5 rounded-full border-2 border-surface', online ? 'bg-success' : 'bg-line-strong')} />}
    </span>
  )
}
export const Kbd = ({ children, className }) => <kbd className={cn('inline-flex h-5 min-w-5 items-center justify-center rounded-[5px] border border-line bg-surface-2 px-1 font-mono text-[10.5px] text-muted', className)}>{children}</kbd>

/* ---------- numbers ---------- */
export function CountUp({ value, format = (n) => Math.round(n).toLocaleString('en-IN'), duration = 1.1 }) {
  const ref = useRef(null)
  const inView = useInView(ref, { once: true })
  useEffect(() => {
    if (!inView) return
    const c = animate(0, value || 0, { duration, ease: EASE, onUpdate: (v) => { if (ref.current) ref.current.textContent = format(v) } })
    return () => c.stop()
  }, [inView, value]) // eslint-disable-line
  return <span ref={ref} className="tnum">{format(0)}</span>
}
export function Stat({ label, value, format, icon: Icon, hint, tone = 'muted', children, className }) {
  return (
    <Card className={cn('group relative overflow-hidden p-5 transition-shadow hover:shadow-card', className)}>
      <div className="flex items-center justify-between">
        <span className="text-[13.5px] font-medium text-muted">{label}</span>
        {Icon && <span className={cn('grid size-9 place-items-center rounded-xl border border-line bg-surface-2 transition-colors group-hover:text-accent', tone === 'accent' ? 'text-accent' : tone === 'amber' ? 'text-amber' : tone === 'danger' ? 'text-danger' : 'text-muted')}><Icon className="size-[18px]" strokeWidth={1.8} /></span>}
      </div>
      <div className="mt-3 font-display text-[32px] leading-none font-semibold">
        <CountUp value={value} format={format} />
      </div>
      {hint && <div className="mt-2.5 text-[13px] text-subtle">{hint}</div>}
      {children}
    </Card>
  )
}
/* circular score ring */
export function ScoreRing({ value = 0, size = 64, stroke = 6, label = true }) {
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const color = value >= 70 ? 'var(--accent)' : value >= 40 ? 'var(--amber)' : 'var(--fg-subtle)'
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} stroke="var(--border)" strokeWidth={stroke} fill="none" />
        <motion.circle cx={size / 2} cy={size / 2} r={r} stroke={color} strokeWidth={stroke} fill="none" strokeLinecap="round"
          strokeDasharray={c} initial={{ strokeDashoffset: c }} animate={{ strokeDashoffset: c * (1 - Math.min(100, value) / 100) }} transition={{ duration: 1.1, ease: EASE }} />
      </svg>
      {label && <span className="absolute inset-0 grid place-items-center font-display font-semibold tnum" style={{ fontSize: size * 0.28 }}>{Math.round(value)}</span>}
    </div>
  )
}
export function Progress({ value, tone = 'accent', className }) {
  const color = { accent: 'bg-accent', success: 'bg-success', warning: 'bg-warning', danger: 'bg-danger', amber: 'bg-amber', fg: 'bg-fg' }[tone]
  return (
    <div className={cn('h-1.5 w-full overflow-hidden rounded-full bg-surface-2', className)}>
      <motion.div initial={{ width: 0 }} animate={{ width: `${Math.max(0, Math.min(100, value))}%` }} transition={{ duration: 0.9, ease: EASE }} className={cn('h-full rounded-full', color)} />
    </div>
  )
}

/* ---------- Overlays ---------- */
function useEsc(open, onClose) {
  useEffect(() => {
    if (!open) return
    const h = (e) => { if (e.key === 'Escape') onClose() }
    addEventListener('keydown', h)
    return () => removeEventListener('keydown', h)
  }, [open, onClose])
}
export function Drawer({ open, onClose, title, desc, children, footer, width = 520 }) {
  useEsc(open, onClose)
  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50">
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} className="absolute inset-0 bg-black/40 backdrop-blur-[2px]" />
          <motion.aside initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }} transition={{ type: 'spring', stiffness: 380, damping: 40 }} style={{ maxWidth: width }} className="absolute top-0 right-0 flex h-full w-full flex-col border-l border-line bg-surface shadow-pop">
            <header className="flex items-start justify-between gap-4 border-b border-line px-6 py-5">
              <div className="min-w-0">
                <h2 className="font-display text-[19px] font-semibold">{title}</h2>
                {desc && <div className="mt-0.5 text-[13.5px] text-muted">{desc}</div>}
              </div>
              <IconButton icon={X} label="Close" onClick={onClose} />
            </header>
            <div className="flex-1 overflow-y-auto px-6 py-5">{children}</div>
            {footer && <footer className="flex flex-wrap justify-end gap-2 border-t border-line bg-surface-2/60 px-6 py-4">{footer}</footer>}
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  )
}
export function Modal({ open, onClose, children, className, title, desc, footer }) {
  useEsc(open, onClose)
  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 grid place-items-center p-4">
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} className="absolute inset-0 bg-black/45 backdrop-blur-[3px]" />
          <motion.div initial={{ opacity: 0, scale: 0.96, y: 8 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.97, y: 4 }} transition={{ type: 'spring', stiffness: 450, damping: 35 }} className={cn('relative max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-line bg-surface shadow-pop', className)}>
            {title && (
              <div className="flex items-start justify-between gap-4 px-6 pt-5">
                <div>
                  <h2 className="font-display text-[19px] font-semibold">{title}</h2>
                  {desc && <p className="mt-1 text-[13.5px] text-muted">{desc}</p>}
                </div>
                <IconButton icon={X} label="Close" onClick={onClose} />
              </div>
            )}
            {children}
            {footer && <div className="flex justify-end gap-2 border-t border-line px-6 py-4">{footer}</div>}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  )
}

/* ---------- Page header / Empty / Skeleton ---------- */
export function PageHeader({ title, desc, actions, eyebrow }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        {eyebrow && <div className="mb-1.5 text-[12px] font-semibold tracking-[0.08em] text-accent uppercase">{eyebrow}</div>}
        <h1 className="font-display text-[28px] leading-tight font-semibold">{title}</h1>
        {desc && <p className="mt-1.5 max-w-2xl text-[14.5px] text-muted">{desc}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}
export function Empty({ icon: Icon, title, desc, action, className }) {
  return (
    <div className={cn('flex flex-col items-center justify-center px-6 py-14 text-center', className)}>
      <div className="relative mb-4 grid size-14 place-items-center rounded-2xl border border-line bg-surface-2">
        <Icon className="size-6 text-muted" strokeWidth={1.6} />
      </div>
      <h3 className="font-semibold">{title}</h3>
      {desc && <p className="mt-1 max-w-sm text-[14px] text-muted">{desc}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}
export const Skeleton = ({ className }) => <div className={cn('shimmer rounded-xl', className)} />
export function Disclaimer({ children, className }) {
  return (
    <div className={cn('flex gap-3 rounded-xl border border-amber/30 bg-amber-soft px-4 py-3 text-[13.5px] leading-relaxed text-fg', className)}>
      <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-amber font-bold text-[12px] text-black">!</span>
      <div>{children}</div>
    </div>
  )
}
export function KV({ k, v, className }) {
  return (
    <div className={cn('flex items-baseline justify-between gap-4 py-2', className)}>
      <span className="text-[13.5px] text-muted">{k}</span>
      <span className="text-right text-[14px] font-medium">{v ?? '—'}</span>
    </div>
  )
}

/* ---------- Motion helpers ---------- */
export const fadeUp = { initial: { opacity: 0, y: 10 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.45, ease: EASE } }
export const stagger = (i, base = 0.04) => ({ initial: { opacity: 0, y: 12 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.5, delay: Math.min(i, 14) * base, ease: EASE } })

export function useDebounced(v, ms = 250) {
  const [d, setD] = useState(v)
  useEffect(() => {
    const t = setTimeout(() => setD(v), ms)
    return () => clearTimeout(t)
  }, [v, ms])
  return d
}
