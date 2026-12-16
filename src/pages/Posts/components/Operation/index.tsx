import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { AlertTriangleIcon, ClockIcon, Loader2Icon, RotateCwIcon } from 'lucide-react'

import { OperationResponse } from '@/interfaces/operation'
import { cn } from '@/lib/utils'
import {
    clock,
    isClosingLane,
    liveSummary,
    num,
    pctLabel,
    stoppedNow,
    StoppedItem,
    summaryDeliveredPercent,
} from '../../operation.utils'
import { monthName, nextPeriod, periodParts } from '../../ahead.utils'
import AheadBoard from './AheadBoard'
import EnginesBoard from './EnginesBoard'
import LiveBoard from './LiveBoard'
import ProductionBoard from './ProductionBoard'
import './production.css'

interface Props {
    data: OperationResponse | undefined
    loading: boolean
    isRefetching: boolean
    /** La API falló: sin datos se enseña «Reintentar»; con datos viejos, se avisa que no se actualizó */
    error?: Error | null
    onRetry?: () => void
}

type Tone = 'ok' | 'warn' | 'bad'

const Tile = ({ label, value, unit, sub, tone }: { label: string, value: string, unit?: string, sub: string, tone: Tone }) => (
    <div className={cn('op-tile shell-glass pulse-rise rounded-3xl', tone)}>
        <span className="op-tile-l">{label}</span>
        <span className="flex items-baseline gap-1.5">
            <span className="pub-big">{value}</span>
            {unit && <span className="op-tile-u">{unit}</span>}
        </span>
        <span className="op-tile-s">{sub}</span>
    </div>
)

/** Lo que está «roto» ahora (el vigilante), en una franja delgada. No es la lista de avisos: nunca los pendientes. */
const StoppedStrip = ({ items, count }: { items: StoppedItem[], count: number }) => {
    const shown = items.slice(0, 3)
    const more = Math.max(0, count - shown.length)
    return (
        <section className="op-stopped" aria-label="Lo que está detenido">
            <AlertTriangleIcon className="size-4 shrink-0" />
            <ul>
                {shown.map(item => (
                    // La frase viene completa de la API, con su «desde las…» (PLAN §8.9): no se le pega otra hora
                    <li key={item.id}><b>{item.title}</b></li>
                ))}
                {more > 0 && <li className="more">y {num(more)} más en la campana</li>}
            </ul>
        </section>
    )
}

/** La carga con la forma de la página: cuatro tarjetas y dos bloques. */
const Skeleton = () => (
    <div className="grid min-w-0 grid-cols-1 gap-4" aria-busy aria-label="Cargando la operación">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {[0, 1, 2, 3].map(index => <span key={index} className="pub-skel h-[108px] rounded-3xl" />)}
        </div>
        <span className="pub-skel h-[180px] rounded-3xl" />
        <span className="pub-skel h-[320px] rounded-3xl" />
    </div>
)

const Failed = ({ onRetry, busy }: { onRetry?: () => void, busy: boolean }) => (
    <section className="shell-glass grid justify-items-start gap-2 rounded-3xl px-6 py-8" role="alert">
        <h2 className="text-[16px] font-extrabold tracking-tight text-foreground">No se pudo cargar la operación</h2>
        <p className="text-[13px] text-muted-foreground">El servidor no contestó. Puede ser un momento; vuelve a intentarlo.</p>
        {onRetry && (
            <button type="button" className="op-retry" onClick={onRetry} disabled={busy} aria-busy={busy}>
                {busy ? <Loader2Icon className="size-3.5 animate-spin" /> : <RotateCwIcon className="size-3.5" />}
                {busy ? 'Reintentando…' : 'Reintentar'}
            </button>
        )}
    </section>
)

/**
 * Publicaciones · Operación (4-dic-2026). Contesta dos preguntas en 5 segundos: «¿ya salió todo?» (el % ENTREGADO del cierre
 * y el en vivo de hoy) y «¿se detuvo algo?» (lo que el vigilante tiene «roto», lo mismo que llega a la campana y al teléfono).
 * Debajo, el detalle: el cierre por sección, el en vivo por carril y los motores.
 */
const Today = ({ data, loading, isRefetching, error, onRetry }: Props) => {
    // Cierre al 100 %: se dobla en una línea y el en vivo sube; aquí se puede volver a abrir.
    const [showClosed, setShowClosed] = useState(false)

    if (!data) return error ? <Failed onRetry={onRetry} busy={loading || isRefetching} /> : <Skeleton />

    // Los carriles del cierre van en la Línea de producción, no aquí
    const live = (data.live ?? []).filter(lane => !isClosingLane(lane))
    const summary = liveSummary(data, live)
    const designLanes = live.filter(lane => lane.alert && lane.designs && lane.designs.total > 0)
    const designsReady = designLanes.filter(lane => lane.designs?.state === 'ready').length
    const designsNone = designLanes.filter(lane => lane.designs?.state === 'missing').length
    const stopped = stoppedNow(data)
    // «4 de 7» grande y abajo el resto de la MISMA frase («salieron · 3 no salieron · 1 más tarde»), sin repetir el número
    const liveValue = `${summary.out} de ${summary.due}`
    const liveRest = summary.text.startsWith(liveValue) ? summary.text.slice(liveValue.length).trim() : summary.text
    const production = data.production ?? null
    const closed = !!production?.summary?.complete
    const delivered = production ? summaryDeliveredPercent(production.summary) : null
    const watch = data.watch
    const productionBoard = production && (
        <ProductionBoard production={production} closingLabel={data.closing_label} />
    )

    return (
        <div className="grid min-w-0 grid-cols-1 gap-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {production ? (
                    <Tile
                        label={`Cierre de ${data.closing_label}`}
                        value={pctLabel(delivered)}
                        unit="entregado"
                        sub={`${num(production.summary.delivered?.done)} de ${num(production.summary.total)} piezas · ${production.summary.sections_done} de ${production.summary.sections} secciones`}
                        tone={closed ? 'ok' : (production.sections ?? []).some(section => section.status?.tone === 'bad') ? 'bad' : 'warn'}
                    />
                ) : (
                    <Tile label={`Cierre de ${data.closing_label}`} value="—" sub="No se pudo calcular el cierre" tone="warn" />
                )}
                <Tile
                    label="En vivo, hoy"
                    value={liveValue}
                    sub={liveRest}
                    tone={summary.stopped ? 'bad' : summary.failed ? 'warn' : 'ok'}
                />
                <Tile
                    label={`Diseños de ${data.month_label}`}
                    value={`${designsReady} de ${designLanes.length}`}
                    sub={designsNone ? `carriles completos · ${designsNone} sin ninguno` : 'carriles con todos sus diseños'}
                    tone={designsNone ? 'bad' : designsReady < designLanes.length ? 'warn' : 'ok'}
                />
                <Tile
                    label="Detenido"
                    value={num(stopped.count)}
                    sub={stopped.count ? `${stopped.count === 1 ? 'cosa detenida' : 'cosas detenidas'} · abajo y en la campana` : 'Nada detenido'}
                    tone={stopped.count ? 'bad' : watch && !watch.fresh ? 'warn' : 'ok'}
                />
            </div>

            {stopped.count > 0 && <StoppedStrip items={stopped.items} count={stopped.count} />}

            {/* La lista de avisos ya no va aquí (David, 3-dic-2026: «esto quítamelo»): siguen en la campana */}
            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[12px] text-muted-foreground">
                {isRefetching ? <Loader2Icon className="size-3 animate-spin" /> : <ClockIcon className="size-3" />}
                <span>Revisado a las {clock(data.generated_at) || '—'}</span>
                {watch && (watch.fresh
                    ? watch.checked_at && <span>· el vigilante revisó a las {clock(watch.checked_at)}</span>
                    : <span className="op-stale">· El vigilante no revisa {watch.checked_at ? `desde las ${clock(watch.checked_at)}` : 'desde hace rato'}</span>)}
                {error && (
                    <span className="op-stale">
                        · No se pudo actualizar; esto es lo de las {clock(data.generated_at)}.{' '}
                        {onRetry && (
                            <button type="button" className="prod-link" onClick={onRetry} disabled={isRefetching}>
                                {isRefetching ? 'Reintentando…' : 'Reintentar'}
                            </button>
                        )}
                    </span>
                )}
            </div>

            {!production && (
                <section className="shell-glass rounded-3xl px-6 py-5" role="status">
                    <h2 className="text-[15px] font-extrabold tracking-tight text-foreground">Cierre de {data.closing_label}</h2>
                    <p className="mt-1 text-[13px] text-muted-foreground">No se pudo calcular el cierre en esta vuelta. Lo demás de la página sí está al día; vuelve a revisar en unos minutos.</p>
                </section>
            )}
            {production && !closed && productionBoard}
            {production && closed && (
                <section className="prod-closed shell-glass pulse-rise rounded-3xl">
                    <span className="prod-chip ok">Entregado</span>
                    <div>
                        <div className="big">Cierre de {data.closing_label} · 100% entregado</div>
                        <div className="meta">{num(production.summary.total)} piezas con vertical, cuadrada y video, y avisadas</div>
                    </div>
                    <button type="button" className="prod-link ml-auto" onClick={() => setShowClosed(open => !open)}>
                        {showClosed ? 'Ocultar el cierre' : 'Volver a ver el cierre'}
                    </button>
                </section>
            )}
            <LiveBoard lanes={live} period={data.period} closingLabel={data.closing_label} monthLabel={data.month_label} summaryText={summary.text} />
            {closed && showClosed && productionBoard}
            <EnginesBoard engines={data.engines ?? []} tmp={data.tmp ?? null} watch={watch} />
        </div>
    )
}

/** `?vista=adelantar`: lo de hoy o adelantar el mes que viene (su nombre sale de la fecha, no está fijo) */
export const AHEAD_VIEW = 'adelantar'

export const useOperationView = () => {
    const [params, setParams] = useSearchParams()
    const ahead = params.get('vista') === AHEAD_VIEW
    const setAhead = (next: boolean) => setParams(current => {
        if (next) current.set('vista', AHEAD_VIEW)
        else current.delete('vista')
        return current
    }, { replace: true })
    return { ahead, setAhead }
}

/**
 * Operación: lo de HOY (el cierre que se entrega, el en vivo y los motores) o, con el selector, adelantar el mes que viene
 * (David, 16-dic-2026: «comenzar a adelantar enero… para que el día 1 ya estemos con un paso adelante»).
 */
const Operation = (props: Props) => {
    const { ahead, setAhead } = useOperationView()
    const period = nextPeriod()
    const label = monthName(periodParts(period).month)
    const options = [
        { key: false, text: 'Hoy' },
        { key: true, text: `Adelantar ${label}` },
    ]

    return (
        <div className="grid min-w-0 grid-cols-1 gap-4">
            <div className="shell-glass gro-tabs" role="tablist" aria-label="Qué ver">
                {options.map(option => (
                    <a key={option.text} role="tab" href="#" aria-selected={ahead === option.key} className={cn(ahead === option.key && 'on')}
                        onClick={event => { event.preventDefault(); setAhead(option.key) }}>
                        {option.text}
                    </a>
                ))}
            </div>
            {ahead ? <AheadBoard period={period} enabled /> : <Today {...props} />}
        </div>
    )
}

export default Operation
