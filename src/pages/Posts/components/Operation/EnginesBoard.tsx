import { BotIcon, ServerIcon } from 'lucide-react'

import { OperationEngine } from '@/interfaces/operation'
import { cn } from '@/lib/utils'
import { formatNumber, formatRelativeTime } from '../../page-utils'
import { operationPill } from '../../operation.utils'

const Queue = ({ engine }: { engine: OperationEngine }) => {
    if (!engine.waiting && !engine.running) {
        return <span className="op-none">{engine.scheduled ? `${formatNumber(engine.scheduled)} programados` : 'Vacía'}</span>
    }

    return (
        <span className="pub-fmt">
            <span><b>{formatNumber(engine.waiting)}</b> en fila · {engine.running} trabajando</span>
            {engine.waiting > 0 && <span>La más vieja: {engine.oldest_minutes} min</span>}
        </span>
    )
}

const EnginesBoard = ({ engines, tmp }: { engines: OperationEngine[], tmp: number | null }) => (
    <section className="shell-glass pulse-rise min-w-0 overflow-hidden rounded-3xl">
        <header className="flex flex-wrap items-center gap-x-3 gap-y-1 px-[18px] py-4">
            <h2 className="text-[15px] font-extrabold tracking-tight">Motores</h2>
            {tmp !== null && (
                <span className={cn('ml-auto text-[12px] text-muted-foreground', tmp >= 80 && 'ent-miss')} title="Ahí arma el servidor los videos: si se llena, fallan">
                    Disco temporal al <b className="text-foreground">{tmp} %</b>
                </span>
            )}
        </header>

        <div className="op-row engine hd">
            <span>Motor</span>
            <span>Fila</span>
            <span>Fallas en 24 h</span>
            <span>Estado</span>
        </div>

        {engines.map(engine => (
            <div key={engine.key} className="op-row engine">
                <span className="flex items-center gap-2.5">
                    <span className={cn('op-ic', engine.agent && 'agent')}>{engine.agent ? <BotIcon className="size-4" /> : <ServerIcon className="size-4" />}</span>
                    <span className="pub-name">
                        <b>{engine.name}</b>
                        <small>{engine.note}{engine.socket === false ? ' · servicio apagado' : engine.worker === false ? ' · sin trabajador' : ''}</small>
                    </span>
                </span>
                <Queue engine={engine} />
                <span className="pub-fmt">
                    <span className={cn(engine.failed_24h > 0 && 'ent-miss')}><b>{formatNumber(engine.failed_24h)}</b></span>
                    {engine.last_failed_at && <span>La última {formatRelativeTime(engine.last_failed_at)}</span>}
                </span>
                <span className={`pub-pill ${operationPill(engine.status)}`}>{engine.status.label}</span>
            </div>
        ))}
    </section>
)

export default EnginesBoard
