import { Loader2Icon, RotateCwIcon } from 'lucide-react'

import { cn } from '@/lib/utils'
import { StrategyImage, StrategyImageStatus } from '@/interfaces/strategyBank'
import { STATUS, num } from '../bank.utils'

export const StatusTag = ({ status, className }: { status: StrategyImageStatus, className?: string }) => (
    <span className={cn('bk-tag', STATUS[status].tone, className)} title={STATUS[status].hint}>{STATUS[status].label}</span>
)

/** El uso de las últimas semanas: cada barra es una semana (vista), y lo rosa, cuántas veces la compartieron. */
export const UsageBars = ({ usage, showLabel = true }: { usage: StrategyImage['usage'], showLabel?: boolean }) => {
    const weeks = [...(usage?.weeks ?? [])].reverse()
    if (!weeks.length) return null
    const top = Math.max(1, ...weeks.map(week => week.served))
    return (
        <div className="grid gap-1" title={weeks.map(week => `Semana del ${week.week.slice(8, 10)}/${week.week.slice(5, 7)}: vista ${week.served}, compartida ${week.shared}`).join('\n')}>
            <div className="bk-usage" aria-hidden>
                {weeks.map(week => (
                    <i key={week.week} style={{ height: `${Math.max(8, 100 * week.served / top)}%` }}>
                        {week.shared > 0 && <u style={{ height: `${Math.max(12, 100 * week.shared / Math.max(1, week.served))}%` }} />}
                    </i>
                ))}
            </div>
            {showLabel && (
                <div className="bk-usage-l">
                    <span>{num(usage?.served)} vista{usage?.served === 1 ? '' : 's'}</span>
                    <span>{num(usage?.shared)} compartida{usage?.shared === 1 ? '' : 's'}</span>
                </div>
            )}
        </div>
    )
}

export const Failed = ({ title, onRetry, busy }: { title: string, onRetry: () => void, busy: boolean }) => (
    <section className="shell-glass grid justify-items-start gap-2 rounded-3xl px-6 py-8" role="alert">
        <h2 className="text-[16px] font-extrabold tracking-tight text-foreground">{title}</h2>
        <p className="text-[13px] text-muted-foreground">El servidor no contestó. Puede ser un momento; vuelve a intentarlo.</p>
        <button type="button" className="bk-btn sm mt-1" onClick={onRetry} disabled={busy} aria-busy={busy}>
            {busy ? <Loader2Icon className="size-3.5 animate-spin" /> : <RotateCwIcon className="size-3.5" />}
            {busy ? 'Reintentando…' : 'Reintentar'}
        </button>
    </section>
)

export const Empty = ({ icon, title, children }: { icon: React.ReactNode, title: string, children?: React.ReactNode }) => (
    <div className="shell-glass grid place-items-center gap-2 rounded-[22px] px-6 py-12 text-center">
        <span className="text-primary">{icon}</span>
        <b className="text-[15px]">{title}</b>
        {children}
    </div>
)
