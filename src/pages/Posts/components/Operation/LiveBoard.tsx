import { CSSProperties, useState } from 'react'
import { ChevronDownIcon, ImageIcon } from 'lucide-react'

import { LaneCell } from '@/interfaces/deliveries'
import { OperationLane, OperationStatus } from '@/interfaces/operation'
import { cn } from '@/lib/utils'
import { shortDate } from '../../deliveries.utils'
import { formatNumber } from '../../page-utils'
import { LiveSamplesModal } from './ProductionSamples'
import './production.css'

const WEEKDAYS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb']

/** «2026-12-03» → «mié 3» */
const dayLabel = (date: string) => `${WEEKDAYS[new Date(`${date}T12:00:00`).getDay()]} ${Number(date.slice(8, 10))}`

const CHIP: Record<OperationStatus['tone'], string> = { ok: 'ok', warn: 'warn', bad: 'bad', plain: 'off' }

/**
 * Cómo se ve un día: verde salió, ámbar con fallas, rojo no corrió, gris no le tocaba o todavía no es su hora. Un
 * carril que sólo corre en días de reto (`alert` false) no se pinta de rojo los días que no corrió.
 */
const dayState = (lane: OperationLane, cell: LaneCell) => {
    if (cell.state === 'ran') return (cell.failed ?? 0) > 0 ? 'block' : 'done'
    if (cell.state === 'closing') return 'wait'
    if (cell.state === 'missing' && lane.alert) return 'miss'
    if (cell.state === 'later') return ''
    return 'wait'
}

const DayBox = ({ lane, date, cell, today, closingLabel }: { lane: OperationLane, date: string, cell: LaneCell, today: boolean, closingLabel: string }) => {
    const pieces = cell.pieces ?? 0
    const failed = cell.failed ?? 0
    const label = `${today ? 'Hoy · ' : ''}${dayLabel(date)}`

    let body: React.ReactNode
    let note = ''
    switch (cell.state) {
        case 'ran':
            body = <>{formatNumber(pieces)} <small>{pieces === 1 ? 'pieza' : 'piezas'}</small></>
            note = failed ? `${formatNumber(failed)} ${failed === 1 ? 'falló' : 'fallaron'} · ${cell.at ?? ''}` : `Salió a las ${cell.at ?? '—'}`
            break
        case 'closing':
            // Su corrida de ese día entregó el cierre del mes pasado: esas piezas van en la Línea de producción
            body = 'Sacó el cierre'
            note = pieces ? `${formatNumber(pieces)} ${pieces === 1 ? 'pieza' : 'piezas'} del cierre de ${closingLabel}` : `Del cierre de ${closingLabel}`
            break
        case 'missing':
            body = lane.alert ? 'No corrió' : 'Sin reto'
            if (lane.alert && today && lane.last_ran) note = `La última vez: ${shortDate(lane.last_ran)}`
            break
        case 'later':
            body = `A las ${lane.time}`
            note = 'Todavía no es su hora'
            break
        case 'unknown':
            body = 'Sin dato'
            break
        default:
            body = 'No le toca'
    }

    return (
        <div className={cn('prod-step', dayState(lane, cell), today && 'today')} title={`${shortDate(date)}${note ? ` · ${note}` : ''}`}>
            <div className="t">{label}</div>
            <div className="c">{body}</div>
            {cell.state === 'ran' && <span className={cn('prod-bar', failed === 0 ? 'ok' : 'warn')}>
                <i className="d" style={{ width: `${pieces + failed > 0 ? (100 * pieces) / (pieces + failed) : 0}%` }} />
            </span>}
            {note && <small className="live-note">{note}</small>}
        </div>
    )
}

/** Sus diseños del mes, como la caja de Plantillas de la Línea de producción. */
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

    const missing = designs.missing.length ? `Faltan: ${designs.missing.join(', ')}` : 'Están todos'
    // Cuántos diseños son: las plantillas del mes que enseña «Ver el arte» (el Cuadro de Honor en vivo tiene 4 casilleros
    // y 10 diseños). Sin ese dato, sus casilleros listos.
    const templates = designs.templates
    const lacking = designs.total - designs.ready

    return (
        <div className={cn('prod-step', designs.state === 'ready' ? 'done' : 'block')} title={missing}>
            <div className="t">Diseños</div>
            <div className="c">{templates !== undefined
                ? <>{formatNumber(templates)} <small>{templates === 1 ? 'diseño' : 'diseños'}</small></>
                : <>{formatNumber(designs.ready)} <small>de {formatNumber(designs.total)}</small></>}</div>
            <span className={cn('prod-bar', designs.state === 'ready' ? 'ok' : 'warn')}>
                <i className="d" style={{ width: `${designs.total ? (100 * designs.ready) / designs.total : 0}%` }} />
            </span>
            {designs.state !== 'ready' && (
                <small className="live-note">
                    {templates !== undefined && `${lacking === 1 ? 'Falta' : `Faltan ${lacking}`}: `}
                    {designs.missing.slice(0, 2).join(', ')}{designs.missing.length > 2 ? '…' : ''}
                </small>
            )}
        </div>
    )
}

const Meta = ({ lane }: { lane: OperationLane }) => {
    const parts: React.ReactNode[] = [<>A las <b>{lane.time}</b></>, <>{lane.note}</>]
    if (lane.makers.length) {
        parts.push(<>Este mes: {lane.makers.map((maker, index) => (
            <span key={maker.code}>{index > 0 && ', '}{maker.label.charAt(0).toLowerCase() + maker.label.slice(1)} <b>{formatNumber(maker.pieces)}</b></span>
        ))}</>)
    } else {
        parts.push(<>Este mes aún sin piezas</>)
    }

    return (
        <div className="meta">
            {parts.map((part, index) => <span key={index}>{index > 0 && ' · '}{part}</span>)}
        </div>
    )
}

const LaneRow = ({ lane, order, closingLabel, onSamples }: { lane: OperationLane, order: number, closingLabel: string, onSamples: (lane: OperationLane) => void }) => {
    const days = Object.entries(lane.cells)
    // Como en la Línea de producción, lo que va perfecto (hoy salió y ningún día falló) se dobla en una línea
    const clean = lane.status.tone === 'ok' && days.every(([, cell]) => ['done', 'wait'].includes(dayState(lane, cell)))
    const [open, setOpen] = useState(!clean)
    const lastDate = days.length ? days[days.length - 1][0] : null
    const ok = lane.status.tone === 'ok'
    const bad = lane.status.tone === 'bad'
    const ran = lane.today.state === 'ran'

    return (
        <div className={cn('prod-sec', ok && 'done', bad && 'bad', !open && 'slim')}>
            <div className="head">
                <span className="n">{ok ? '✓' : bad ? '!' : order}</span>
                <div className="min-w-0">
                    <div className="name">
                        {lane.name}
                        <span className={cn('prod-chip', lane.status.code === 'later' ? 'run' : CHIP[lane.status.tone])}>{lane.status.label}</span>
                    </div>
                    <Meta lane={lane} />
                </div>
                <div className="big">
                    {ran ? formatNumber(lane.today.pieces ?? 0) : '—'}
                    <small>piezas hoy</small>
                </div>
            </div>

            {open && (
                <div className="prod-steps" style={{ '--cols': days.length + 1 } as CSSProperties}>
                    <DesignBox lane={lane} />
                    {days.map(([date, cell]) => <DayBox key={date} lane={lane} date={date} cell={cell} today={date === lastDate} closingLabel={closingLabel} />)}
                </div>
            )}

            <div className="prod-sec-actions">
                <button type="button" className="prod-link" onClick={() => setOpen(value => !value)}>
                    <ChevronDownIcon className={cn('size-3.5 transition-transform', open && 'rotate-180')} />
                    {open ? 'Ocultar los días' : 'Ver los días'}
                </button>
                <button type="button" className="prod-link" onClick={() => onSamples(lane)}>
                    <ImageIcon className="size-3.5" />Ver el arte
                </button>
            </div>
        </div>
    )
}

/**
 * En vivo, hoy (3-dic-2026, David: «trabajarlo igual al de Línea de producción e integrar si salió hoy y sus días»):
 * cada carril es una sección con sus diseños y una caja por día, la de hoy marcada, y su «Ver el arte» con las plantillas
 * del mes (4-dic-2026).
 */
const LiveBoard = ({ lanes, period, closingLabel }: { lanes: OperationLane[], period: string, closingLabel: string }) => {
    const [samplesOf, setSamplesOf] = useState<OperationLane | null>(null)
    const due = lanes.filter(lane => lane.alert && ['ran', 'missing'].includes(lane.today.state))
    const ran = due.filter(lane => lane.today.state === 'ran').length
    const failing = lanes.filter(lane => lane.today.state === 'ran' && (lane.today.failed ?? 0) > 0).length
    const later = lanes.filter(lane => lane.today.state === 'later').length

    return (
        <section className="prod-board shell-glass pulse-rise min-w-0 rounded-3xl">
            <header>
                <h2>En vivo, hoy</h2>
                <span className="aside">
                    Corrieron <b className="text-foreground">{ran} de {due.length}</b>
                    {failing > 0 && <> · {failing} con fallas</>}
                    {later > 0 && <> · {later} más tarde</>}
                </span>
            </header>
            <div className="prod-legend">
                <span><i className="sw ok" />Salió</span>
                <span><i className="sw warn" />Con fallas</span>
                <span><i className="sw bad" />No corrió</span>
                <span><i className="sw off" />Más tarde o no le toca</span>
            </div>
            {lanes.map((lane, index) => <LaneRow key={lane.key} lane={lane} order={index + 1} closingLabel={closingLabel} onSamples={setSamplesOf} />)}
            <LiveSamplesModal key={samplesOf?.key ?? 'closed'} period={period} lane={samplesOf} onClose={() => setSamplesOf(null)} />
        </section>
    )
}

export default LiveBoard
