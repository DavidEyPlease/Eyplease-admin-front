import { useState } from 'react'
import { AlertTriangleIcon, CheckCircle2Icon, ClockIcon, Loader2Icon, OctagonAlertIcon } from 'lucide-react'

import { OperationResponse } from '@/interfaces/operation'
import { cn } from '@/lib/utils'
import { formatRelativeTime } from '../../page-utils'
import BoardSkeleton from '../Board/BoardSkeleton'
import ClosingBoard from './ClosingBoard'
import EnginesBoard from './EnginesBoard'
import LiveBoard from './LiveBoard'
import ProductionBoard from './ProductionBoard'

/** Cuántos avisos se ven de entrada; los demás se despliegan. */
const ALERTS_SHOWN = 5

interface Props {
    data: OperationResponse | undefined
    loading: boolean
    isRefetching: boolean
}

const Tile = ({ label, value, sub, tone }: { label: string, value: string, sub: string, tone: 'ok' | 'warn' | 'bad' }) => (
    <div className={cn('op-tile shell-glass pulse-rise rounded-3xl', tone)}>
        <span className="op-tile-l">{label}</span>
        <span className="pub-big">{value}</span>
        <span className="op-tile-s">{sub}</span>
    </div>
)

/**
 * Publicaciones · Operación: si ya salió cada entrega del cierre y cada carril en vivo, quién la hizo (agente de IA,
 * Astra o plantilla), si están sus diseños y cómo van los motores. Lo que se detiene sube arriba y a la campana.
 */
const Operation = ({ data, loading, isRefetching }: Props) => {
    const [allAlerts, setAllAlerts] = useState(false)
    // Cierre al 100 %: se dobla en una línea y el en vivo sube; aquí se puede volver a abrir.
    const [showClosed, setShowClosed] = useState(false)

    if (loading || !data) return <BoardSkeleton />

    const closingOut = data.closing.filter(entry => entry.published && entry.pending === 0).length
    const due = data.live.filter(lane => lane.alert && ['ran', 'missing'].includes(lane.today.state))
    const missing = due.filter(lane => lane.today.state === 'missing').length
    const designLanes = data.live.filter(lane => lane.alert && lane.designs && lane.designs.total > 0)
    const designsReady = designLanes.filter(lane => lane.designs?.state === 'ready').length
    const designsNone = designLanes.filter(lane => lane.designs?.state === 'missing').length
    const enginesBad = data.engines.filter(engine => engine.status.tone === 'bad').length
    const enginesWarn = data.engines.filter(engine => engine.status.tone === 'warn').length
    const enginesOk = data.engines.length - enginesBad - enginesWarn
    const alerts = allAlerts ? data.alerts : data.alerts.slice(0, ALERTS_SHOWN)
    const production = data.production ?? null
    const closed = !!production?.summary.complete
    const productionBoard = production && (
        <ProductionBoard production={production} closingLabel={data.closing_label} monthLabel={data.month_label} today={data.today} />
    )

    return (
        <div className="grid min-w-0 grid-cols-1 gap-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {production ? (
                    <Tile
                        label={`Cierre de ${data.closing_label}`}
                        value={production.summary.percent === null ? '—' : `${Math.round(production.summary.percent)}%`}
                        sub={`${production.summary.sections_done} de ${production.summary.sections} secciones entregadas`}
                        tone={production.summary.complete ? 'ok' : data.alerts.some(alert => alert.block === 'closing' && alert.tone === 'bad') ? 'bad' : 'warn'}
                    />
                ) : (
                    <Tile
                        label={`Cierre de ${data.closing_label}`}
                        value={`${closingOut} de ${data.closing.length}`}
                        sub="entregas ya salieron"
                        tone={closingOut === data.closing.length ? 'ok' : data.alerts.some(alert => alert.block === 'closing' && alert.tone === 'bad') ? 'bad' : 'warn'}
                    />
                )}
                <Tile
                    label="En vivo, hoy"
                    value={`${due.length - missing} de ${due.length}`}
                    sub={missing ? `corrieron · ${missing} no` : 'carriles corrieron'}
                    tone={missing ? 'bad' : due.some(lane => lane.status.tone === 'warn') ? 'warn' : 'ok'}
                />
                <Tile
                    label="Diseños en vivo"
                    value={`${designsReady} de ${designLanes.length}`}
                    sub={designsNone ? `carriles completos · ${designsNone} sin ninguno` : 'carriles con todos sus diseños'}
                    tone={designsNone ? 'bad' : designsReady < designLanes.length ? 'warn' : 'ok'}
                />
                <Tile
                    label="Motores"
                    value={`${enginesOk} de ${data.engines.length}`}
                    sub={enginesBad + enginesWarn ? `bien · ${enginesBad + enginesWarn} con problema` : 'trabajando bien'}
                    tone={enginesBad ? 'bad' : enginesWarn ? 'warn' : 'ok'}
                />
            </div>

            <div className="grid gap-2">
                {data.alerts.length === 0 ? (
                    <p className="ent-ok"><CheckCircle2Icon className="size-4 shrink-0" />Nada detenido. Todo va en tiempo.</p>
                ) : alerts.map(alert => (
                    <p key={alert.id} className={cn('pub-alert', alert.tone === 'bad' && 'ent-bad')}>
                        {alert.tone === 'bad' ? <OctagonAlertIcon className="mt-0.5 size-4 shrink-0" /> : <AlertTriangleIcon className="mt-0.5 size-4 shrink-0" />}
                        <span><b>{alert.title}.</b> {alert.text}</span>
                    </p>
                ))}
                {data.alerts.length > ALERTS_SHOWN && (
                    <button type="button" className="prep-more" onClick={() => setAllAlerts(open => !open)}>
                        {allAlerts ? 'Ver menos' : `Ver ${data.alerts.length - ALERTS_SHOWN} avisos más`}
                    </button>
                )}
                <span className="flex items-center gap-1.5 text-[12px] text-muted-foreground">
                    {isRefetching ? <Loader2Icon className="size-3 animate-spin" /> : <ClockIcon className="size-3" />}
                    Revisado {formatRelativeTime(data.generated_at)} · los avisos también llegan a la campana
                </span>
            </div>

            {!production && <ClosingBoard label={data.closing_label} entries={data.closing} />}
            {production && !closed && productionBoard}
            {closed && (
                <section className="prod-closed shell-glass pulse-rise rounded-3xl">
                    <span className="prod-chip ok">Cierre entregado</span>
                    <div>
                        <div className="big">Cierre de {data.closing_label} · 100 %</div>
                        <div className="meta">{production.summary.total.toLocaleString('es-MX')} piezas · verticales, cuadradas y videos entregados y avisados</div>
                    </div>
                    <button type="button" className="prod-link ml-auto" onClick={() => setShowClosed(open => !open)}>
                        {showClosed ? 'Ocultar el cierre' : 'Volver a ver el cierre'}
                    </button>
                </section>
            )}
            <LiveBoard lanes={data.live} />
            {closed && showClosed && productionBoard}
            <EnginesBoard engines={data.engines} tmp={data.tmp} />
        </div>
    )
}

export default Operation
