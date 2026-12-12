import { motion } from 'motion/react'
import { ShieldAlert, ShieldCheck, ShieldHalf } from 'lucide-react'
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis, Legend } from 'recharts'
import { Badge, EASE } from './ui'
import { cn, RISK, SEVERITY, STATUS, ZONE } from '../lib/utils'

export function RiskBadge({ level, className }) {
  const r = RISK[level]
  if (!r) return <Badge className={className}>Unknown</Badge>
  return <Badge tone={r.tone} dot className={className}>{r.label}</Badge>
}
export const StatusBadge = ({ status }) => <Badge tone={STATUS[status]?.tone || 'neutral'}>{STATUS[status]?.label || status}</Badge>
export const SeverityBadge = ({ severity }) => <Badge tone={SEVERITY[severity]?.tone || 'neutral'}>{SEVERITY[severity]?.label || severity}</Badge>
export const ZoneBadge = ({ type }) => <Badge tone={ZONE[type]?.tone || 'neutral'}>{ZONE[type]?.label || type}</Badge>

export const RiskIcon = ({ level, className }) => {
  const Icon = level === 'HIGH' ? ShieldAlert : level === 'MODERATE' ? ShieldHalf : ShieldCheck
  return <Icon className={className} style={{ color: RISK[level]?.color }} strokeWidth={1.8} />
}

/* semicircle gauge for a 0-100 risk score */
export function RiskGauge({ score = 0, level = 'SAFE', size = 220 }) {
  const stroke = 16
  const r = (size - stroke) / 2
  const len = Math.PI * r
  const color = RISK[level]?.color || 'var(--fg-subtle)'
  return (
    <div className="relative" style={{ width: size, height: size / 2 + 12 }}>
      <svg width={size} height={size / 2 + stroke / 2} viewBox={`0 0 ${size} ${size / 2 + stroke / 2}`}>
        <path d={`M ${stroke / 2} ${size / 2} A ${r} ${r} 0 0 1 ${size - stroke / 2} ${size / 2}`} stroke="var(--border)" strokeWidth={stroke} fill="none" strokeLinecap="round" />
        <motion.path d={`M ${stroke / 2} ${size / 2} A ${r} ${r} 0 0 1 ${size - stroke / 2} ${size / 2}`} stroke={color} strokeWidth={stroke} fill="none" strokeLinecap="round"
          strokeDasharray={len} initial={{ strokeDashoffset: len }} animate={{ strokeDashoffset: len * (1 - Math.min(100, score) / 100) }} transition={{ duration: 1.1, ease: EASE }} />
      </svg>
      <div className="absolute inset-x-0 bottom-0 text-center">
        <div className="font-display text-[40px] leading-none font-semibold tnum" style={{ color }}>{score}</div>
        <div className="mt-1 text-[12px] font-medium text-subtle">risk score / 100</div>
      </div>
    </div>
  )
}

/* factors that explain the risk score */
export function RiskFactors({ factors = [], className }) {
  return (
    <ul className={cn('divide-y divide-line', className)}>
      {factors.map((f, i) => (
        <motion.li key={f.key + i} initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.05, duration: 0.35, ease: EASE }} className="flex items-start gap-3 py-2.5">
          <span className={cn('mt-0.5 inline-flex h-6 min-w-11 items-center justify-center rounded-md px-1.5 font-mono text-[12px] font-semibold tnum',
            f.points > 0 ? 'bg-danger-soft text-danger' : f.points < 0 ? 'bg-success-soft text-success' : 'bg-surface-2 text-muted')}>
            {f.points > 0 ? `+${f.points}` : f.points}
          </span>
          <span className="min-w-0">
            <span className="block text-[14px] font-medium">{f.label}</span>
            {f.detail && <span className="block text-[13px] text-muted">{f.detail}</span>}
          </span>
        </motion.li>
      ))}
    </ul>
  )
}

const tip = {
  contentStyle: { background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12, boxShadow: 'var(--shadow-md)', fontSize: 13, color: 'var(--fg)' },
  labelStyle: { color: 'var(--fg-muted)', marginBottom: 4 }, itemStyle: { color: 'var(--fg)' }, cursor: { fill: 'var(--surface-hover)' },
}
const axis = { stroke: 'var(--fg-subtle)', fontSize: 12, tickLine: false, axisLine: false }

export function Donut({ data, height = 220, center, sub }) {
  const total = data.reduce((s, d) => s + d.value, 0)
  return (
    <div className="relative" style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie data={total ? data : [{ name: 'none', value: 1, color: 'var(--border)' }]} dataKey="value" nameKey="name" innerRadius="68%" outerRadius="92%" paddingAngle={total ? 2 : 0} stroke="none" startAngle={90} endAngle={-270}>
            {(total ? data : [{ color: 'var(--border)' }]).map((d, i) => <Cell key={i} fill={d.color} />)}
          </Pie>
          {total > 0 && <Tooltip {...tip} />}
        </PieChart>
      </ResponsiveContainer>
      <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
        <div>
          <div className="font-display text-[28px] leading-none font-semibold tnum">{center ?? total}</div>
          {sub && <div className="mt-1 text-[12px] text-subtle">{sub}</div>}
        </div>
      </div>
    </div>
  )
}

export function Legend2({ data }) {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1.5">
      {data.map((d) => (
        <span key={d.name} className="inline-flex items-center gap-2 text-[13px] text-muted">
          <span className="size-2.5 rounded-full" style={{ background: d.color }} /> {d.name} <span className="font-semibold text-fg tnum">{d.value}</span>
        </span>
      ))}
    </div>
  )
}

export function TrendChart({ data, keys, height = 240, x = 'day' }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={data} margin={{ top: 8, right: 8, left: -22, bottom: 0 }}>
        <defs>
          {keys.map((k) => (
            <linearGradient key={k.key} id={`g-${k.key}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={k.color} stopOpacity={0.28} />
              <stop offset="100%" stopColor={k.color} stopOpacity={0} />
            </linearGradient>
          ))}
        </defs>
        <CartesianGrid stroke="var(--border)" strokeDasharray="3 4" vertical={false} />
        <XAxis dataKey={x} {...axis} interval="preserveStartEnd" minTickGap={18} />
        <YAxis {...axis} allowDecimals={false} />
        <Tooltip {...tip} />
        {keys.length > 1 && <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12.5, color: 'var(--fg-muted)' }} />}
        {keys.map((k) => <Area key={k.key} type="monotone" dataKey={k.key} name={k.label} stroke={k.color} strokeWidth={2} fill={`url(#g-${k.key})`} />)}
      </AreaChart>
    </ResponsiveContainer>
  )
}

export function HBars({ data, height = 240, color = 'var(--accent)' }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} layout="vertical" margin={{ top: 4, right: 12, left: 4, bottom: 0 }}>
        <CartesianGrid stroke="var(--border)" strokeDasharray="3 4" horizontal={false} />
        <XAxis type="number" {...axis} allowDecimals={false} />
        <YAxis type="category" dataKey="label" {...axis} width={150} />
        <Tooltip {...tip} />
        <Bar dataKey="value" name="Incidents" fill={color} radius={[0, 6, 6, 0]} maxBarSize={20} />
      </BarChart>
    </ResponsiveContainer>
  )
}
