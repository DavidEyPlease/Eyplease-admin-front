import { useState } from 'react'
import { BotIcon, ChevronDownIcon, ServerIcon } from 'lucide-react'

import { OperationEngine, OperationWatch } from '@/interfaces/operation'
import { cn } from '@/lib/utils'
import { formatRelativeTime } from '../../page-utils'
import { num, operationPill } from '../../operation.utils'

/** La columna Fila: la frase de la API (`detail`) cuando viene; si no, lo que hay en fila. */
const Queue = ({ engine }: { engine: OperationEngine }) => {
    if (engine.detail) return <span className="op-none">{engine.detail}</span>
    if (!engine.waiting && !engine.running) {
        return <span className="op-none">{engine.scheduled ? `${num(engine.scheduled)} programados` : 'Vacía'}</span>
    }

    return (
        <span className="pub-fmt">
            <span><b>{num(engine.waiting)}</b> en fila · {num(engine.running)} trabajando</span>
            {engine.waiting > 0 && <span>La más vieja: {num(engine.oldest_minutes)} min</span>}
        </span>
    )
}

const Row = ({ engine, why }: { engine: OperationEngine, why?: string }) => {
    const agent = engine.agent || engine.kind === 'service'
    return (
        <div className="op-row engine">
            <span className="flex min-w-0 items-center gap-2.5">
                <span className={cn('op-ic', agent && 'agent')}>{agent ? <BotIcon className="size-4" /> : <ServerIcon className="size-4" />}</span>
                <span className="pub-name min-w-0">
                    <b>{engine.name}</b>
                    <small>{engine.note}</small>
                    {why && <small className="op-why">{why}</small>}
                </span>
            </span>
            <Queue engine={engine} />
            <span className="pub-fmt">
                <span className={cn(engine.failed_24h > 0 && 'ent-miss')}><b>{num(engine.failed_24h)}</b> {engine.failed_24h === 1 ? 'falla' : 'fallas'}</span>
                {engine.last_failed_at && <span>La última {formatRelativeTime(engine.last_failed_at)}</span>}
            </span>
            <span className={`pub-pill ${operationPill(engine.status)}`}>{engine.status.label}</span>
        </div>
    )
}

/**
 * Motores: lo que tiene problema arriba (Detenido, Apagado, Con fallas, Lento: por su tono); lo sano, plegado en una línea («6 al día»). El disco temporal va como una línea
 * llana al final.
 */
const EnginesBoard = ({ engines, tmp, watch }: { engines: OperationEngine[], tmp: number | null, watch?: OperationWatch }) => {
    const [showHealthy, setShowHealthy] = useState(false)
    const withStatus = engines.filter(engine => engine.status)
    const problems = withStatus.filter(engine => ['warn', 'bad'].includes(engine.status.tone))
        .sort((a, b) => (a.status.tone === b.status.tone ? 0 : a.status.tone === 'bad' ? -1 : 1))
    const healthy = withStatus.filter(engine => !problems.includes(engine))
    const working = healthy.filter(engine => engine.status.code === 'working' || engine.waiting > 0 || engine.running > 0).length
    // La causa se dice UNA vez: si la Fila ya trae `detail` («No arranca desde las 10:53»), no se repite bajo el nombre
    const why = (engine: OperationEngine) => {
        if (engine.detail || !engine.incident_id || !watch) return undefined
        return watch.incidents?.find(incident => incident.id === engine.incident_id)?.title
    }

    return (
        <section className="shell-glass pulse-rise min-w-0 overflow-hidden rounded-3xl">
            <header className="flex flex-wrap items-center gap-x-3 gap-y-1 px-[18px] py-4">
                <h2 className="text-[15px] font-extrabold tracking-tight">Motores</h2>
                <span className="ml-auto text-[12px] text-muted-foreground">
                    {problems.length ? `${problems.length} con problema · ${healthy.length} bien` : `${healthy.length} ${working ? 'bien' : 'al día'}`}
                </span>
            </header>

            {problems.length > 0 && (
                <>
                    <div className="op-row engine hd">
                        <span>Motor</span>
                        <span>Fila</span>
                        <span>Fallas en 24 h</span>
                        <span>Estado</span>
                    </div>
                    {problems.map(engine => <Row key={engine.key} engine={engine} why={why(engine)} />)}
                </>
            )}

            {healthy.length > 0 && (
                <>
                    <button type="button" className="op-fold" aria-expanded={showHealthy} onClick={() => setShowHealthy(open => !open)}>
                        <ChevronDownIcon className={cn('size-3.5 transition-transform', showHealthy && 'rotate-180')} />
                        <span>
                            <b>{healthy.length} {working ? 'bien' : 'al día'}</b>
                            {working > 0 && ` · ${working} trabajando`}
                            {!showHealthy && <span className="op-fold-names"> · {healthy.map(engine => engine.name).join(', ')}</span>}
                        </span>
                    </button>
                    {showHealthy && healthy.map(engine => <Row key={engine.key} engine={engine} why={why(engine)} />)}
                </>
            )}

            {tmp !== null && (
                <p className={cn('op-disk', tmp >= 92 ? 'bad' : tmp >= 80 && 'warn')} title="Ahí arma el servidor los videos: si se llena, fallan">
                    Disco temporal al {tmp} %{tmp >= 80 ? ' · si se llena, los videos fallan' : ''}
                </p>
            )}
        </section>
    )
}

export default EnginesBoard
