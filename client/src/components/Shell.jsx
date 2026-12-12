import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import {
  Bell, BarChart3, FileText, Fingerprint, Gauge, LayoutDashboard, LifeBuoy, LogOut, Map, MapPinned, Menu, Moon, Route,
  Search, ShieldAlert, Siren, Sun, UserRound, Users, X,
} from 'lucide-react'
import { useAuth, useLive, useTheme } from '../lib/store'
import { ago, cn } from '../lib/utils'
import { Avatar, EASE, Kbd } from './ui'
import Logo from './Logo'
import { SosProvider, useSos } from './Sos'

const NAV = {
  tourist: [
    ['Overview', '/app', LayoutDashboard], ['Plan safe trip', '/app/plan', Route], ['Digital identity', '/app/identity', Fingerprint],
    ['Incident center', '/app/incidents', ShieldAlert], ['Nearby assistance', '/app/nearby', LifeBuoy],
    ['Notifications', '/app/notifications', Bell], ['Profile & safety', '/app/profile', UserRound],
  ],
  admin: [
    ['Admin overview', '/app/admin', Gauge], ['Incidents', '/app/admin/incidents', ShieldAlert], ['Tourists', '/app/admin/tourists', Users],
    ['Risk zones', '/app/admin/zones', MapPinned], ['GPS records', '/app/admin/gps', Map], ['Reports & settings', '/app/admin/reports', FileText],
    ['Notifications', '/app/notifications', Bell],
  ],
}
export const navFor = (role) => NAV[role] || NAV.tourist

function NavItems({ role, onNavigate, unread }) {
  return (
    <nav className="flex flex-col gap-0.5">
      {navFor(role).map(([label, to, Icon]) => (
        <NavLink key={to} to={to} end={to === '/app' || to === '/app/admin'} onClick={onNavigate}
          className={({ isActive }) => cn('group relative flex h-10 items-center gap-3 rounded-xl px-3 text-[14px] font-medium transition-colors', isActive ? 'text-fg' : 'text-muted hover:bg-surface-hover hover:text-fg')}>
          {({ isActive }) => (
            <>
              {isActive && <motion.span layoutId="nav-active" transition={{ type: 'spring', stiffness: 500, damping: 40 }} className="absolute inset-0 rounded-xl border border-line bg-surface shadow-xs" />}
              <Icon className={cn('relative size-[18px]', isActive && 'text-accent')} strokeWidth={1.8} />
              <span className="relative flex-1">{label}</span>
              {label === 'Notifications' && unread > 0 && <span className="relative rounded-full bg-accent px-1.5 text-[11px] font-semibold text-accent-fg tnum">{unread}</span>}
            </>
          )}
        </NavLink>
      ))}
    </nav>
  )
}

function NotificationsPopover() {
  const { notifs, unread, markRead } = useLive()
  const [open, setOpen] = useState(false)
  const nav = useNavigate()
  const ref = useRef(null)
  useEffect(() => {
    if (!open) return undefined
    const h = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false) }
    addEventListener('mousedown', h)
    return () => removeEventListener('mousedown', h)
  }, [open])
  return (
    <div className="relative" ref={ref}>
      <button onClick={() => setOpen((o) => !o)} aria-label="Notifications" className="relative grid size-10 place-items-center rounded-xl border border-line bg-surface text-muted transition-colors hover:text-fg">
        <Bell className="size-[18px]" strokeWidth={1.8} />
        {unread > 0 && <span className="absolute -top-1 -right-1 grid h-5 min-w-5 place-items-center rounded-full bg-accent px-1 text-[11px] font-bold text-accent-fg tnum">{unread > 9 ? '9+' : unread}</span>}
      </button>
      <AnimatePresence>
        {open && (
          <motion.div initial={{ opacity: 0, y: -6, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.25, ease: EASE }}
            className="absolute top-12 right-0 z-40 w-[min(400px,calc(100vw-24px))] overflow-hidden rounded-2xl border border-line bg-surface shadow-pop">
            <div className="flex items-center justify-between border-b border-line px-4 py-3">
              <span className="font-semibold">Notifications</span>
              <button onClick={() => markRead()} className="text-[13px] font-medium text-accent-soft-fg hover:underline">Mark all read</button>
            </div>
            <div className="max-h-[420px] overflow-y-auto">
              {notifs.length === 0 && <div className="px-4 py-10 text-center text-[14px] text-muted">You are all caught up.</div>}
              {notifs.slice(0, 12).map((n) => (
                <button key={n.id} onClick={() => { markRead([n.id]); setOpen(false); if (n.link) nav(n.link) }}
                  className="flex w-full gap-3 border-b border-line px-4 py-3 text-left transition-colors last:border-0 hover:bg-surface-hover">
                  <span className={cn('mt-1.5 size-2 shrink-0 rounded-full', n.read ? 'bg-transparent' : n.kind === 'incident' ? 'bg-danger' : 'bg-accent')} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[14px] font-medium">{n.title}</span>
                    {n.body && <span className="mt-0.5 line-clamp-2 block text-[13px] text-muted">{n.body}</span>}
                    <span className="mt-1 block text-[12px] text-subtle">{ago(n.createdAt)}</span>
                  </span>
                </button>
              ))}
            </div>
            <Link to="/app/notifications" onClick={() => setOpen(false)} className="block border-t border-line px-4 py-3 text-center text-[13.5px] font-medium text-muted hover:text-fg">See all notifications</Link>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

function CommandPalette({ open, onClose, role }) {
  const [q, setQ] = useState('')
  const [i, setI] = useState(0)
  const nav = useNavigate()
  const { toggle } = useTheme()
  const { signOut } = useAuth()
  const sos = useSos()
  const items = useMemo(() => [
    ...(role === 'tourist' ? [{ label: 'Emergency SOS', hint: 'Action', icon: Siren, run: () => sos.open() }] : []),
    ...navFor(role).map(([label, to, Icon]) => ({ label, hint: 'Go to', icon: Icon, run: () => nav(to) })),
    { label: 'Switch theme', hint: 'Action', icon: Moon, run: () => toggle() },
    { label: 'Sign out', hint: 'Action', icon: LogOut, run: () => signOut() },
  ], [role, nav, toggle, signOut, sos])
  const list = items.filter((x) => x.label.toLowerCase().includes(q.toLowerCase()))
  useEffect(() => { if (open) { setQ(''); setI(0) } }, [open])
  const go = (x) => { onClose(); x?.run() }
  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[60] flex items-start justify-center p-4 pt-[14vh]">
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} className="absolute inset-0 bg-black/45 backdrop-blur-[3px]" />
          <motion.div initial={{ opacity: 0, scale: 0.97, y: -8 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.98 }} transition={{ type: 'spring', stiffness: 500, damping: 38 }}
            className="relative w-full max-w-xl overflow-hidden rounded-2xl border border-line bg-surface shadow-pop">
            <div className="flex items-center gap-3 border-b border-line px-4">
              <Search className="size-[18px] text-subtle" />
              <input autoFocus value={q} onChange={(e) => { setQ(e.target.value); setI(0) }} placeholder="Jump to a page or action…"
                onKeyDown={(e) => {
                  if (e.key === 'ArrowDown') { e.preventDefault(); setI((x) => Math.min(list.length - 1, x + 1)) }
                  if (e.key === 'ArrowUp') { e.preventDefault(); setI((x) => Math.max(0, x - 1)) }
                  if (e.key === 'Enter') go(list[i])
                  if (e.key === 'Escape') onClose()
                }}
                className="h-14 flex-1 bg-transparent text-[15px] outline-none placeholder:text-subtle" />
              <Kbd>Esc</Kbd>
            </div>
            <div className="max-h-[50vh] overflow-y-auto p-2">
              {list.map((x, k) => (
                <button key={x.label} onMouseEnter={() => setI(k)} onClick={() => go(x)} className={cn('flex h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-[14px]', k === i ? 'bg-surface-hover text-fg' : 'text-muted')}>
                  <x.icon className="size-4" strokeWidth={1.8} />
                  <span className="flex-1">{x.label}</span>
                  <span className="text-[12px] text-subtle">{x.hint}</span>
                </button>
              ))}
              {list.length === 0 && <div className="py-8 text-center text-[14px] text-muted">Nothing found</div>}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  )
}

function ShellInner() {
  const { user, signOut } = useAuth()
  const { theme, toggle } = useTheme()
  const { unread, connected } = useLive()
  const sos = useSos()
  const [mobile, setMobile] = useState(false)
  const [palette, setPalette] = useState(false)
  const loc = useLocation()
  const nav = useNavigate()
  const role = user.role
  const title = navFor(role).filter(([, to]) => loc.pathname === to || (to !== '/app' && to !== '/app/admin' && loc.pathname.startsWith(to))).sort((a, b) => b[1].length - a[1].length)[0]?.[0]
    || (role === 'admin' ? 'Admin overview' : 'Overview')

  useEffect(() => {
    const h = (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setPalette((p) => !p) } }
    addEventListener('keydown', h)
    return () => removeEventListener('keydown', h)
  }, [])
  useEffect(() => { setMobile(false) }, [loc.pathname])

  const doSignOut = async () => { nav('/login', { replace: true }); await signOut() }

  const sidebar = (
    <div className="flex h-full flex-col gap-5 p-4">
      <Link to={role === 'admin' ? '/app/admin' : '/app'} className="px-1.5 pt-1"><Logo sub={role === 'admin' ? 'Control room' : 'Smart tourist safety'} /></Link>
      <button onClick={() => setPalette(true)} className="flex h-10 items-center gap-2.5 rounded-xl border border-line bg-surface px-3 text-[13.5px] text-subtle transition-colors hover:border-line-strong hover:text-muted">
        <Search className="size-4" /> <span className="flex-1 text-left">Search</span> <Kbd>Ctrl</Kbd><Kbd>K</Kbd>
      </button>
      <div className="flex-1 overflow-y-auto">
        <div className="mb-2 px-3 text-[11px] font-semibold tracking-[0.1em] text-subtle uppercase">{role === 'admin' ? 'Control room' : 'Protection console'}</div>
        <NavItems role={role} unread={unread} onNavigate={() => setMobile(false)} />
      </div>
      {role === 'tourist' && (
        <button onClick={() => sos.open()} className="sos-ring flex h-12 items-center justify-center gap-2 rounded-xl bg-danger text-[15px] font-semibold text-white transition-opacity hover:opacity-90">
          <Siren className="size-5" /> Emergency SOS
        </button>
      )}
      <div className="flex items-center gap-3 rounded-xl border border-line bg-surface p-2.5">
        <Avatar name={user.fullName} size={36} />
        <div className="min-w-0 flex-1">
          <div className="truncate text-[13.5px] font-semibold">{user.fullName}</div>
          <div className="truncate font-mono text-[11.5px] text-muted">{role === 'admin' ? user.orgName || 'Administrator' : user.touristId || 'ID pending verification'}</div>
        </div>
        <button onClick={doSignOut} title="Sign out" aria-label="Sign out" className="grid size-8 place-items-center rounded-lg text-muted hover:bg-surface-hover hover:text-danger"><LogOut className="size-4" /></button>
      </div>
    </div>
  )

  return (
    <div className="min-h-dvh bg-bg">
      <aside className="no-print fixed inset-y-0 left-0 z-30 hidden w-[264px] border-r border-line bg-bg-subtle lg:block">{sidebar}</aside>
      <AnimatePresence>
        {mobile && (
          <div className="fixed inset-0 z-50 lg:hidden">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setMobile(false)} className="absolute inset-0 bg-black/45" />
            <motion.aside initial={{ x: '-100%' }} animate={{ x: 0 }} exit={{ x: '-100%' }} transition={{ type: 'spring', stiffness: 380, damping: 40 }} className="absolute inset-y-0 left-0 w-[284px] border-r border-line bg-bg-subtle">
              <button onClick={() => setMobile(false)} className="absolute top-4 right-3 grid size-9 place-items-center rounded-lg text-muted" aria-label="Close menu"><X className="size-5" /></button>
              {sidebar}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      <div className="lg:pl-[264px]">
        <header className="no-print sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-line bg-bg/85 px-4 backdrop-blur-md sm:px-6">
          <button onClick={() => setMobile(true)} className="grid size-10 place-items-center rounded-xl border border-line bg-surface text-muted lg:hidden" aria-label="Open menu"><Menu className="size-5" /></button>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 text-[13px] text-subtle">
              <span className="hidden sm:inline">{role === 'admin' ? 'Control room' : 'Tourist'}</span><span className="hidden sm:inline">/</span>
              <span className="truncate font-medium text-fg">{title}</span>
            </div>
          </div>
          <span className="hidden items-center gap-2 rounded-full border border-line px-3 py-1 text-[12px] text-muted md:inline-flex" title={connected ? 'Live alerts connected' : 'Reconnecting'}>
            <span className={cn('live-dot size-2 rounded-full', connected ? 'bg-success text-success' : 'bg-warning text-warning')} /> {connected ? 'Protection online' : 'Reconnecting'}
          </span>
          {role === 'tourist' && (
            <button onClick={() => sos.open()} className="inline-flex h-10 items-center gap-2 rounded-xl bg-danger px-3.5 text-[13.5px] font-semibold text-white hover:opacity-90 lg:hidden">
              <Siren className="size-4" /> SOS
            </button>
          )}
          {role === 'admin' && (
            <Link to="/app/admin/reports" className="hidden h-10 items-center gap-2 rounded-xl border border-line bg-surface px-3 text-[13.5px] font-medium text-muted hover:text-fg sm:inline-flex"><BarChart3 className="size-4" /> Reports</Link>
          )}
          <button onClick={(e) => toggle(e)} aria-label="Switch theme" className="grid size-10 place-items-center rounded-xl border border-line bg-surface text-muted transition-colors hover:text-fg">
            <AnimatePresence mode="wait" initial={false}>
              <motion.span key={theme} initial={{ rotate: -90, opacity: 0 }} animate={{ rotate: 0, opacity: 1 }} exit={{ rotate: 90, opacity: 0 }} transition={{ duration: 0.25 }}>
                {theme === 'dark' ? <Sun className="size-[18px]" strokeWidth={1.8} /> : <Moon className="size-[18px]" strokeWidth={1.8} />}
              </motion.span>
            </AnimatePresence>
          </button>
          <NotificationsPopover />
        </header>
        <AnimatePresence mode="wait">
          <motion.main key={loc.pathname} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.3, ease: EASE }}
            className="mx-auto w-full max-w-[1680px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
            <Outlet />
          </motion.main>
        </AnimatePresence>
      </div>
      <CommandPalette open={palette} onClose={() => setPalette(false)} role={role} />
    </div>
  )
}

export default function Shell() {
  return <SosProvider><ShellInner /></SosProvider>
}
