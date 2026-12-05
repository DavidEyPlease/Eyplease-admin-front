import { LaneCell, LaneOutcome } from '@/interfaces/deliveries'
import {
    OperationLane,
    OperationLiveSummary,
    OperationResponse,
    OperationStatus,
    ProductionSection,
    ProductionSummary,
} from '@/interfaces/operation'

/**
 * Operación (4-dic-2026, «la página se lee en 5 segundos»). Todo campo nuevo del contrato (PLAN §4) es opcional: si la API
 * todavía no lo manda, estas funciones caen a lo que ya viene hoy, sin romper la página.
 */

/** La píldora de un motor: los mismos colores de «Qué falta» y Entregas. */
export const operationPill = (status: OperationStatus) => {
    if (status.tone === 'ok') return 'done'
    if (status.tone === 'bad') return 'bad'
    if (status.tone === 'warn') return 'day'
    if (status.code === 'working') return 'run'
    return 'off'
}

/**
 * Los carriles del cierre (el Cuadro de Honor de Unidad y del Área, del 1 al 7) ya salen en la Línea de producción, con su
 * «Ver el arte»: no van en «En vivo, hoy» (David, 4-dic-2026). Sus llaves en la API (PostDeliveriesService) terminan en `_cierre`.
 */
export const isClosingLane = (lane: { key: string }) => lane.key.endsWith('_cierre')

/** «1,531» (también si llega vacío) */
export const num = (value: number | null | undefined) => (value ?? 0).toLocaleString('es-MX')

/** «52%» · «99.5%» (lo que casi llega no se redondea a 100) · «—» */
export const pctLabel = (value: number | null | undefined) => {
    if (value === null || value === undefined || Number.isNaN(value)) return '—'
    const rounded = value >= 99.5 && value < 100 ? Math.floor(value * 10) / 10 : Math.round(value)
    return `${rounded}%`
}

const MX = 'America/Mexico_City'

/** La hora de México de una fecha de la API, sin cero a la izquierda como la escribe la API: «8:51», «16:35» */
export const clock = (iso?: string | null) => {
    if (!iso) return ''
    const date = new Date(iso)
    return Number.isNaN(date.getTime()) ? '' : date.toLocaleTimeString('es-MX', { hour: 'numeric', minute: '2-digit', hour12: false, timeZone: MX })
}

/* ------------------------------------------------------------------ El cierre: un solo número, lo ENTREGADO */

/** % entregado del cierre: `percent_delivered`; con la API de antes, entregadas ÷ total. */
export const summaryDeliveredPercent = (summary: ProductionSummary) => {
    if (summary.percent_delivered !== undefined) return summary.percent_delivered
    const total = summary.total ?? 0
    return total > 0 ? (100 * (summary.delivered?.done ?? 0)) / total : null
}

/** Entregadas de una sección (completas y avisadas). Con la API de antes, el paso «Entregadas». */
export const sectionDelivered = (section: ProductionSection) => section.delivered ?? section.steps?.delivered?.done ?? 0

export const sectionDeliveredPercent = (section: ProductionSection) => {
    if (section.percent_delivered !== undefined) return section.percent_delivered
    return section.total > 0 ? (100 * sectionDelivered(section)) / section.total : null
}

/** Los problemas de una sección, el más grave primero. Con la API de antes, los que ya se saben de la entrega. */
export const sectionProblems = (section: ProductionSection): { tone: 'warn' | 'bad', text: string }[] => {
    if (section.problems) return [...section.problems].sort((a, b) => (a.tone === b.tone ? 0 : a.tone === 'bad' ? -1 : 1))
    const delivered = section.steps?.delivered
    const list: { tone: 'warn' | 'bad', text: string }[] = []
    if (delivered?.incomplete) list.push({ tone: 'bad', text: delivered.incomplete === 1 ? '1 se avisó sin estar completa' : `${num(delivered.incomplete)} se avisaron sin estar completas` })
    if (delivered?.waiting) list.push({ tone: 'warn', text: delivered.waiting === 1 ? '1 completa sin avisar' : `${num(delivered.waiting)} completas sin avisar` })
    return list
}

/* ------------------------------------------------------------------ En vivo: cada día dice qué pasó */

/** Qué pasó un día. Con la API de antes (sin `outcome`), se deduce del estado. Un `outcome` que el front no conoce pasa tal cual. */
export const cellOutcome = (lane: OperationLane, cell: LaneCell | undefined): LaneOutcome | 'unknown' | (string & {}) => {
    if (!cell) return 'unknown'
    if (cell.outcome) return cell.outcome
    switch (cell.state) {
        case 'ran': return (cell.failed ?? 0) > 0 ? 'failed' : (cell.pieces ?? 0) > 0 ? 'out' : 'empty'
        case 'closing': return 'closing'
        case 'missing': return lane.alert ? 'not_run' : 'off'
        case 'later': return 'later'
        case 'unknown': return 'unknown'
        default: return 'off'
    }
}

/** Los carriles que ya debían haber salido hoy y cuántos salieron, no salieron o van más tarde (PLAN §8.5: en vivo no dice «detenido»). */
export const liveSummary = (data: Pick<OperationResponse, 'live_summary'>, lanes: OperationLane[]): OperationLiveSummary => {
    if (data.live_summary) return data.live_summary
    // Con la API de antes: la misma cuenta, armada aquí (sin la causa: la API de antes no la sabe)
    const outcomes = lanes.filter(lane => lane.alert && lane.today).map(lane => cellOutcome(lane, lane.today))
    const out = outcomes.filter(code => ['out', 'partial', 'empty', 'failed', 'closing'].includes(code)).length
    const stopped = outcomes.filter(code => ['no_design', 'not_run'].includes(code)).length
    const failed = outcomes.filter(code => code === 'failed').length
    const later = outcomes.filter(code => code === 'later').length
    const due = out + stopped
    const text = [
        `${out} de ${due} salieron`,
        stopped ? `${stopped} no ${stopped === 1 ? 'salió' : 'salieron'}` : '',
        failed ? `${failed} con fallas` : '',
        later ? `${later} más tarde` : '',
    ].filter(Boolean).join(' · ')
    return { due, out, stopped, failed, later, text }
}

/** Piezas de este mes de un carril: `month_pieces`; si no viene, lo que suman sus cajas por día (la misma medida). */
export const laneMonthPieces = (lane: OperationLane) => lane.month_pieces
    ?? Object.values(lane.cells ?? {}).reduce((sum, cell) => sum + (cell.state === 'ran' ? cell.pieces ?? 0 : 0), 0)

/* ------------------------------------------------------------------ Lo detenido: el veredicto del vigilante */

/** `since` sólo sirve para ordenar: la hora, si aplica, ya viene dentro de `title` (PLAN §8.9). */
export interface StoppedItem {
    id: string
    title: string
    since: string | null
}

/**
 * Lo que está «roto» ahora. La fuente es el vigilante (`watch`), el mismo que va a la campana y al teléfono. Sin `watch` (API
 * de antes): los avisos rojos de la página y los motores en rojo. Nunca los «pendientes».
 */
export const stoppedNow = (data: OperationResponse): { count: number, items: StoppedItem[], fromWatch: boolean } => {
    if (data.watch) {
        const items = (data.watch.incidents ?? [])
            .filter(incident => incident.kind === 'roto')
            .map(incident => ({ id: incident.id, title: incident.title, since: incident.opened_at }))
        return { count: data.watch.counts?.broken ?? items.length, items, fromWatch: true }
    }
    const alerts = (data.alerts ?? []).filter(alert => alert.tone === 'bad')
        .map(alert => ({ id: alert.id, title: alert.title, since: alert.at }))
    const engineAlert = alerts.length > 0 && (data.alerts ?? []).some(alert => alert.tone === 'bad' && alert.block === 'engines')
    const engines = engineAlert ? [] : (data.engines ?? []).filter(engine => engine.status?.tone === 'bad')
        .map(engine => ({ id: `engine-${engine.key}`, title: `${engine.name}: ${engine.status.label.toLowerCase()}`, since: null }))
    const items = [...alerts, ...engines]
    return { count: items.length, items, fromWatch: false }
}
