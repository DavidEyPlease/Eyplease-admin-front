import { LaneCell } from '@/interfaces/deliveries'
import { OperationLane } from '@/interfaces/operation'
import { cn } from '@/lib/utils'
import { dayOf, shortDate } from '../../deliveries.utils'
import { formatNumber } from '../../page-utils'
import { operationPill } from '../../operation.utils'
import { Designs, Makers } from './parts'

/**
 * Un cuadrito por día: verde salió, ámbar con fallas, rojo no corrió, gris no le tocaba o todavía no es su hora. Un
 * carril que sólo corre en días de reto (`alert` false) no se pinta de rojo los días que no corrió.
 */
const dotState = (lane: OperationLane, cell: LaneCell) => {
    if (cell.state === 'ran') return (cell.failed ?? 0) > 0 ? 'fail' : 'ok'
    if (cell.state === 'missing' && lane.alert) return 'miss'
    return 'off'
}

const dotTitle = (lane: OperationLane, date: string, cell: LaneCell) => {
    const day = shortDate(date)
    switch (cell.state) {
        case 'ran': return `${day}: ${formatNumber(cell.pieces ?? 0)} piezas${cell.at ? ` (${cell.at})` : ''}${cell.failed ? ` · ${cell.failed} fallaron` : ''}`
        case 'missing': return lane.alert ? `${day}: no corrió` : `${day}: sin reto`
        case 'later': return `${day}: le toca a las ${lane.time}`
        case 'unknown': return `${day}: sin dato`
        default: return `${day}: no le toca`
    }
}

const Today = ({ lane }: { lane: OperationLane }) => {
    const cell = lane.today

    return (
        <span className="grid justify-items-start gap-1">
            <span className={`pub-pill ${operationPill(lane.status)}`}>{lane.status.label}</span>
            {cell.state === 'ran' && (
                <small className="op-sub">{formatNumber(cell.pieces ?? 0)} piezas{cell.at ? ` · ${cell.at}` : ''}</small>
            )}
            {cell.state === 'missing' && lane.last_ran && <small className="op-sub">La última vez: {shortDate(lane.last_ran)}</small>}
        </span>
    )
}

const LiveBoard = ({ lanes }: { lanes: OperationLane[] }) => {
    const due = lanes.filter(lane => lane.alert && ['ran', 'missing'].includes(lane.today.state))
    const ran = due.filter(lane => lane.today.state === 'ran').length

    return (
        <section className="shell-glass pulse-rise min-w-0 overflow-hidden rounded-3xl">
            <header className="flex flex-wrap items-center gap-x-3 gap-y-1 px-[18px] py-4">
                <h2 className="text-[15px] font-extrabold tracking-tight">En vivo, hoy</h2>
                <span className="ent-legend ml-auto">
                    <span><i className="op-dot ok" /> salió</span>
                    <span><i className="op-dot fail" /> con fallas</span>
                    <span><i className="op-dot miss" /> no corrió</span>
                    <span className="text-foreground">Corrieron <b>{ran} de {due.length}</b></span>
                </span>
            </header>

            <div className="op-row live hd">
                <span>Carril</span>
                <span>Hoy</span>
                <span>Últimos días</span>
                <span>Diseños</span>
                <span>Quién la hace</span>
            </div>

            {lanes.map(lane => (
                <div key={lane.key} className="op-row live">
                    <span className="pub-name">
                        <b>{lane.name}</b>
                        <small>{lane.time} · {lane.note}</small>
                    </span>
                    <Today lane={lane} />
                    <span className="op-dots">
                        {Object.entries(lane.cells).map(([date, cell]) => (
                            <span key={date} title={dotTitle(lane, date, cell)}>
                                <i className={cn('op-dot', dotState(lane, cell))} />
                                <b>{dayOf(date)}</b>
                            </span>
                        ))}
                    </span>
                    <Designs designs={lane.designs} />
                    <Makers makers={lane.makers} />
                </div>
            ))}
        </section>
    )
}

export default LiveBoard
