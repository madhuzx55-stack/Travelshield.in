import { cn } from '../lib/utils'

export function Mark({ className, size = 36 }) {
  return (
    <span className={cn('grid shrink-0 place-items-center rounded-xl bg-fg text-bg', className)} style={{ width: size, height: size }}>
      <svg viewBox="0 0 32 32" style={{ width: size * 0.66, height: size * 0.66 }} fill="none">
        <path d="M16 4.5l9 3.4v7c0 5.6-3.8 9.6-9 11.8-5.2-2.2-9-6.2-9-11.8v-7z" stroke="var(--accent)" strokeWidth="2.4" strokeLinejoin="round" />
        <path d="M16 10.5a3.6 3.6 0 0 1 3.6 3.6c0 2.7-3.6 6.4-3.6 6.4s-3.6-3.7-3.6-6.4a3.6 3.6 0 0 1 3.6-3.6z" fill="var(--accent)" />
        <circle cx="16" cy="14.1" r="1.3" fill="var(--fg)" />
      </svg>
    </span>
  )
}

export default function Logo({ className, sub = 'Smart tourist safety' }) {
  return (
    <span className={cn('flex items-center gap-2.5', className)}>
      <Mark />
      <span className="leading-none">
        <span className="block font-display text-[18px] font-semibold">TravelShield</span>
        {sub && <span className="mt-1 block text-[10.5px] font-medium tracking-[0.08em] text-subtle uppercase">{sub}</span>}
      </span>
    </span>
  )
}
