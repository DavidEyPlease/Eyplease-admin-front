import { CSSProperties, useState } from 'react'
import { ChevronDownIcon, ImageIcon } from 'lucide-react'

import { LaneCell } from '@/interfaces/deliveries'
import { OperationLane } from '@/interfaces/operation'
import { cn } from '@/lib/utils'
import { shortDate } from '../../deliveries.utils'
import { cellOutcome, laneMonthPieces, num } from '../../operation.utils'
import { LiveSamplesModal } from './ProductionSamples'
import StatusIcon, { StatusKind } from './StatusIcon'
import './production.css'

const WEEKDAYS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb']

/** «2026-12-03» → «mié 3» */
const dayLabel = (date: string) => `${WEEKDAYS[new Date(`${date}T12:00:00`).getDay()]} ${Number(date.slice(8, 10))}`

const CHIP: Record<OperationLane['status']['tone'], string> = { ok: 'ok', warn: 'warn', bad: 'bad', plain: 'off' }

/** La insignia del carril: su estado (no su lugar en la lista). */
const laneKind = (lane: OperationLane): StatusKind => {
    if (lane.status?.tone === 'ok') return 'ok'
    if (lane.status?.tone === 'bad') return 'bad'
    if (lane.status?.tone === 'warn') return 'warn'
    return lane.status?.code === 'later' || lane.today?.state === 'later' ? 'later' : 'plain'
}

/**
 * Cómo se ve un día, igual que la leyenda: verde salió · ámbar salió a medias o con fallas · rojo no salió · gris sin piezas,
 * hizo el cierre, más tarde o no le toca.
 */
const DAY_CLASS: Record<string, string> = {
    out: 'done', partial: 'block', failed: 'block', no_design: 'miss', not_run: 'miss',
    empty: 'wait', closing: 'wait', later: '', off: 'wait', unknown: 'wait',
}
/** Un desenlace que el front no conoce va en tono neutro (no se lee como «salió» ni como «no salió») */
const dayClass = (outcome: string) => DAY_CLASS[outcome] ?? ''

/** Hoy está mal: le tocaba y no salió, o salió con fallas o a medias. Sólo esos carriles abren solos. */
const BAD_TODAY = ['no_design', 'not_run', 'failed', 'partial']

const pieces = (count: number) => <>{num(count)} <small>{count === 1 ? 'pieza' : 'piezas'}</small></>

const DayBox = ({ lane, date, cell, today, closingLabel }: { lane: OperationLane, date: string, cell: LaneCell, today: boolean, closingLabel: string }) => {
    const outcome = cellOutcome(lane, cell)
    const made = cell.pieces ?? 0
    const failed = cell.failed ?? 0
    const at = cell.at ? `a las ${cell.at}` : ''

    let body: React.ReactNode
    let note = ''
    switch (outcome) {
        case 'out':
            body = pieces(made)
            note = cell.reason || `Salió ${at}`.trim()
            break
        case 'partial':
            body = pieces(made)
            note = cell.reason || (cell.skipped ? `${num(cell.skipped)} sin diseño` : 'Salió a medias')
            break
        case 'empty':
            body = 'Sin piezas'
            note = cell.reason || `Salió ${at}`.trim()
            break
        case 'failed':
            body = pieces(made)
            note = cell.reason || `${num(failed)} ${failed === 1 ? 'falló' : 'fallaron'}`
            break
        case 'no_design':
            body = 'No salió'
            note = cell.reason || 'Falta el diseño'
            break
        case 'not_run':
            // La causa la dice la API en `reason` («Sin registro de la causa», «No arrancó: revisar el programador»)
            body = 'No salió'
            note = cell.reason || (today && lane.last_ran ? `La última vez: ${shortDate(lane.last_ran)}` : '')
            break
        case 'closing':
            // Su corrida de ese día entregó el cierre del mes pasado: esas piezas van en el cierre
            body = 'Hizo el cierre'
            note = made ? `${num(made)} ${made === 1 ? 'pieza' : 'piezas'} del cierre de ${closingLabel}` : `Del cierre de ${closingLabel}`
            break
        case 'later':
            body = `A las ${lane.time}`
            note = 'Todavía no es su hora'
            break
        case 'off':
            body = 'No le toca'
            break
        case 'unknown':
            body = 'Sin dato'
            break
        default:
            // Un desenlace nuevo de la API: lo que ella diga, sin inventarle estado
            body = made ? pieces(made) : 'Sin dato'
            note = cell.reason ?? ''
    }

    return (
        <div className={cn('prod-step', dayClass(outcome), today && 'today')} title={`${shortDate(date)}${note ? ` · ${note}` : ''}`}>
            <div className="t">{dayLabel(date)}</div>
            <div className="c">{body}</div>
            {note && <small className="live-note clamp">{note}</small>}
        </div>
    )
}

/** Sus diseños del mes: listos de los que pide, y qué falta en palabras (`lines` de la API cuando vienen). */
const DesignBox = ({ lane }: { lane: OperationLane }) => {
    const designs = lane.designs
    if (!designs || designs.state === 'none') {
        return (
            <div className="prod-step wait">
                <div className="t">Diseños</div>
                <div className="c">{designs ? 'No lleva' : 'Sin revisar'}</div>
            </div>
        )
    }

    const ready = designs.state === 'ready'
    const missing = designs.missing ?? []
    const lines = designs.lines ?? (missing.length ? [`Falta: ${missing.slice(0, 2).join(', ')}${missing.length > 2 ? ` y ${missing.length - 2} más` : ''}`] : [])

    return (
        <div className={cn('prod-step', ready ? 'done' : 'block')} title={(designs.lines ?? missing).join(' · ')}>
            <div className="t">Diseños</div>
            <div className="c">{num(designs.ready)} <small>de {num(designs.total)}</small></div>
            {!ready && lines.slice(0, 2).map(line => <small key={line} className="live-note clamp">{line}</small>)}
        </div>
    )
}

const Meta = ({ lane }: { lane: OperationLane }) => {
    const month = laneMonthPieces(lane)
    return (
        <div className="meta">
            <span>A las <b>{lane.time}</b></span>
            {lane.note && <span> · {lane.note}</span>}
            <span> · {month ? <>Este mes <b>{num(month)}</b> {month === 1 ? 'pieza' : 'piezas'}</> : 'Este mes aún sin piezas'}</span>
        </div>
    )
}

const LaneRow = ({ lane, closingLabel, onSamples }: { lane: OperationLane, closingLabel: string, onSamples: (lane: OperationLane) => void }) => {
    const days = Object.entries(lane.cells ?? {})
    const kind = laneKind(lane)
    const todayOutcome = cellOutcome(lane, lane.today)
    // Sólo se abre solo lo que HOY está mal; lo demás, plegado aunque otro día haya fallado
    const [open, setOpen] = useState(BAD_TODAY.includes(todayOutcome))
    const lastDate = days.length ? days[days.length - 1][0] : null
    const madeToday = ['out', 'partial', 'empty', 'failed'].includes(todayOutcome)
    const status = lane.status ?? { code: '', tone: 'plain' as const, label: '' }

    return (
        <div className={cn('prod-sec', kind === 'ok' && 'done', kind === 'bad' && 'bad', !open && 'slim')}>
            <div className="head">
                <StatusIcon kind={kind} />
                <div className="min-w-0">
                    <div className="name">
                        <span>{lane.name}</span>
                        {status.label && <span className={cn('prod-chip', CHIP[status.tone] ?? 'off')}>{status.label}</span>}
                        {status.reason && <span className={cn('prod-reason', status.tone)}>{status.reason}</span>}
                    </div>
                    <Meta lane={lane} />
                </div>
                <div className="big">
                    {madeToday ? num(lane.today?.pieces ?? 0) : '—'}
                    <small>piezas hoy</small>
                </div>
            </div>

            {open && (
                <div className="prod-steps live" style={{ '--cols': days.length + 1 } as CSSProperties}>
                    <DesignBox lane={lane} />
                    {days.map(([date, cell]) => <DayBox key={date} lane={lane} date={date} cell={cell} today={date === lastDate} closingLabel={closingLabel} />)}
                </div>
            )}

            <div className="prod-sec-actions">
                <button type="button" className="prod-link" aria-expanded={open} onClick={() => setOpen(value => !value)}>
                    <ChevronDownIcon className={cn('size-3.5 transition-transform', open && 'rotate-180')} />
                    {open ? 'Ocultar los días' : 'Ver los días'}
                </button>
                <button type="button" className="prod-link" onClick={() => onSamples(lane)}>
                    <ImageIcon className="size-3.5" />Ver los diseños
                </button>
            </div>
        </div>
    )
}

interface Props {
    lanes: OperationLane[]
    period: string
    closingLabel: string
    monthLabel: string
    /** La misma frase de la tarjeta de arriba (`live_summary.text`) */
    summaryText: string
}

/**
 * En vivo, hoy: cada carril con su estado (y por qué), sus diseños del mes y una caja por día que dice qué pasó: salió,
 * salió a medias, no salió porque falta el diseño, no corrió… La de hoy, marcada.
 */
const LiveBoard = ({ lanes, period, closingLabel, summaryText }: Props) => {
    const [samplesOf, setSamplesOf] = useState<OperationLane | null>(null)

    return (
        <section className="prod-board shell-glass pulse-rise min-w-0 rounded-3xl">
            <header>
                <h2>En vivo, hoy</h2>
                <span className="aside">{summaryText}</span>
            </header>
            <div className="prod-legend">
                <span><i className="sw ok" />Salió</span>
                <span><i className="sw warn" />A medias o con fallas</span>
                <span><i className="sw bad" />No salió</span>
                <span><i className="sw off" />Sin piezas, más tarde o no le toca</span>
            </div>
            {lanes.map(lane => <LaneRow key={lane.key} lane={lane} closingLabel={closingLabel} onSamples={setSamplesOf} />)}
            <LiveSamplesModal key={samplesOf?.key ?? 'closed'} period={period} lane={samplesOf} onClose={() => setSamplesOf(null)} />
        </section>
    )
}

export default LiveBoard
