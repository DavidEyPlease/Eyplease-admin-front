import { DeliveryStatus, LaneCell } from './deliveries'

/** Operación (`GET /posts/operation`): si salió cada entrega del cierre y cada carril en vivo, quién la hizo, sus diseños y los motores. */

export type OperationTone = 'ok' | 'plain' | 'warn' | 'bad'

export interface OperationStatus {
    code: string
    tone: OperationTone
    label: string
    /** Por qué está así, ya escrito por la API («El agente no arranca desde las 10:52»). Opcional: la API de antes no lo manda */
    reason?: string | null
}

/** Quién hizo las imágenes: el agente de IA del servidor, Astra (pegado aparte) o la plantilla. */
export interface OperationMaker {
    code: 'agent' | 'astra' | 'template'
    label: string
    pieces: number
}

/** Los diseños que encuentra: `none` = no lleva diseño en Próximo mes. null = no se pudo revisar. */
export interface OperationDesigns {
    state: 'ready' | 'partial' | 'missing' | 'none'
    ready: number
    total: number
    missing: string[]
    /** En vivo: cuántas plantillas usa este mes (las de «Ver el arte»); `total` son sus casilleros */
    templates?: number
    /** Frases listas («Le falta el video», «Colombia: faltan 4»). Si vienen, se pintan éstas y no `missing` */
    lines?: string[]
}

export interface OperationClosing {
    key: string
    name: string
    mode: 'auto' | 'manual'
    when: string
    status: DeliveryStatus
    published: boolean
    pieces: number
    clients: number
    pending: number
    pending_no_design: number
    ready_since: string | null
    notified: number
    makers: OperationMaker[]
    designs: OperationDesigns | null
}

export interface OperationLane {
    key: string
    name: string
    time: string
    note: string
    alert: boolean
    today: LaneCell
    last_ran: string | null
    cells: Record<string, LaneCell>
    makers: OperationMaker[]
    designs: OperationDesigns | null
    /** Usa los code de la tabla del PLAN §3 (out, partial, empty, no_design, failed, not_run, closing, later, off) y trae `reason` */
    status: OperationStatus
    /** UNA medida para «este mes»: la misma que suman las cajas por día */
    month_pieces?: number
}

export interface OperationEngine {
    key: string
    name: string
    note: string
    agent: boolean
    waiting: number
    running: number
    scheduled: number
    oldest_minutes: number
    failed_24h: number
    last_failed_at: string | null
    /** Si algún trabajador escucha su fila (null: el servidor no deja mirar) */
    worker: boolean | null
    /** Los agentes: si su servicio está prendido (null: no se pudo mirar) */
    socket: boolean | null
    status: OperationStatus
    /** `service` = agente o tarea con servicio propio (lotes privados, reportero…) */
    kind?: 'queue' | 'service'
    unit?: string | null
    /** El incidente del vigilante que explica su estado */
    incident_id?: string | null
    /** Frase llana para la columna Fila («Se arrancan solos cuando hay videos», «No arranca desde las 10:52») */
    detail?: string | null
}

export interface OperationAlert {
    id: string
    tone: 'warn' | 'bad'
    block: 'closing' | 'live' | 'designs' | 'engines'
    title: string
    text: string
    /** Desde cuándo está prendido (la campana lo cuenta como nuevo una vez) */
    at: string
}

/** Lo que tiene abierto el vigilante (`OperationWatchService`): lo mismo que va a la campana y al teléfono. */
export interface OperationWatchIncident {
    id: string
    kind: 'roto' | 'pendiente'
    block: 'closing' | 'live' | 'designs' | 'engines'
    /** Llano, sin nombres de systemd */
    title: string
    text: string
    opened_at: string
    section_keys?: string[]
    lane_key?: string
    engine_key?: string
    unit?: string
}

export interface OperationWatch {
    /** Última vuelta buena del vigilante */
    checked_at: string | null
    /** false = lleva más de 15 min sin revisar */
    fresh: boolean
    counts: { broken: number, pending: number }
    /** Lo abierto, lo «roto» primero */
    incidents: OperationWatchIncident[]
}

/** «5 de 7 salieron · 2 se detuvieron · 1 más tarde»: la usan IGUAL la tarjeta de arriba y el bloque En vivo */
export interface OperationLiveSummary {
    due: number
    out: number
    stopped: number
    failed: number
    later: number
    text: string
}

export interface OperationResponse {
    period: string
    closing_of: string
    month_label: string
    closing_label: string
    today: string
    generated_at: string
    designs_checked_at: string | null
    days: string[]
    closing: OperationClosing[]
    /** La línea de producción del cierre (null si no se pudo calcular) */
    production?: OperationProduction | null
    live: OperationLane[]
    engines: OperationEngine[]
    /** Qué tan lleno está el disco temporal del servidor, en por ciento */
    tmp: number | null
    alerts: OperationAlert[]
    /** Campos nuevos (dic-2026): opcionales, la API de antes no los manda */
    watch?: OperationWatch
    live_summary?: OperationLiveSummary
}

/* ------------------------------------------------------------------ Producción del cierre (3-dic-2026)
 * Va dentro de Operación (`production`): el cierre por sección y formato, de la API ProductionStatusService. */

export type ProductionTone = 'ok' | 'plain' | 'warn' | 'bad' | 'run'
export type ProductionNoteTone = 'run' | 'warn' | 'bad' | 'you' | 'plain'
export type ProductionStepKey = 'design' | 'vertical' | 'square' | 'video' | 'delivered'
export type ProductionReportStatus = 'recibido' | 'trabajando' | 'entregado' | 'detenido' | 'aplicado'

/** El último reporte de un encargo de un agente (Astra, Sol, el agente de piezas…). */
export interface ProductionReport {
    id: string
    agent: string
    agent_label: string
    assignment: string
    section_key: string
    section: string
    work: 'diseno' | 'piezas'
    formats: Array<'vertical' | 'cuadrada' | 'video'>
    total: number
    done: Partial<Record<'vertical' | 'cuadrada' | 'video', number>>
    status: ProductionReportStatus
    open: boolean
    stale: boolean
    blocked_by: string | null
    delivered_at: string | null
    breakdown: Record<string, number> | null
    eta: string | null
    note: string | null
    reports: number
    started_at: string
    reported_at: string
}

/** Un paso de la línea: plantillas, verticales, cuadradas, videos o entrega. */
export interface ProductionStep {
    label: string
    done: number
    total: number
    complete: boolean
    /** Formatos: hechas con arte provisional (un encargo de un agente sigue abierto) */
    provisional?: number
    /** Formatos: cuántas esperan en la fila del servidor, y desde cuándo */
    queued?: number
    queued_since?: string | null
    /**
     * Formatos en fila: el ritmo que midió la API con los archivos que se van subiendo. `queued_since` es cuando se lanzó;
     * `started_at`, cuando el servidor de verdad empezó (sin él, espera turno detrás de otra sección).
     */
    measured?: boolean
    started_at?: string | null
    last_at?: string | null
    per_hour?: number | null
    eta?: string | null
    /** Plantillas: cuáles faltan */
    missing?: string[]
    report?: Pick<ProductionReport, 'agent' | 'agent_label' | 'assignment' | 'status' | 'total' | 'done' | 'blocked_by' | 'reported_at'> | null
    /** Entrega: avisadas sin estar completas y completas sin avisar */
    incomplete?: number
    waiting?: number
}

export interface ProductionBatch {
    publication?: { published: number, excluded: number } | null
    name: string
    section: string
    format: 'vertical' | 'square' | 'video'
    source: 'agent' | 'render'
    made: number
    total: number
    reviewed: number | null
    failed?: number
    status: string
}

export interface ProductionSection {
    batches?: ProductionBatch[]
    key: string
    name: string
    order: number
    mode: 'auto' | 'manual'
    when: string
    sections: string[]
    formats: Array<'vertical' | 'square' | 'video'>
    total: number
    posts: number
    clients: number
    pending: number
    pending_by_section?: Array<{ name: string, count: number }>
    pending_no_design: number
    paused: number
    percent: number | null
    makers: { astra: number, agent: number, template: number }
    steps: Partial<Record<ProductionStepKey, ProductionStep>>
    current: ProductionStepKey | null
    reports: ProductionReport[]
    /** code: empty · done · blocked · running · to_apply · waiting_design · not_launched · missing_format · to_notify (PLAN §3) */
    status: { code: string, tone: ProductionTone, label: string, reason?: string | null }
    notes: { tone: ProductionNoteTone, text: string }[]
    /** Campos nuevos (dic-2026), opcionales: */
    /** Piezas con todos sus formatos Y avisadas */
    delivered?: number
    percent_delivered?: number | null
    /** «140 se avisaron sin video», «13 hechas sin apartado» (lo más grave primero) */
    problems?: { tone: 'warn' | 'bad', text: string }[]
    /** El lote del agente, en una línea */
    lot?: { made: number, total: number, published: number, unplaced: number } | null
    /** Una caja de Diseños por encargo, CON su nombre */
    design_boxes?: { name: string, ready: number, total: number }[]
}

export interface ProductionFormatTotal {
    done: number
    provisional: number
    queued: number
    total: number
}

export interface ProductionSummary {
    total: number
    percent: number | null
    formats: Record<'vertical' | 'square' | 'video', ProductionFormatTotal>
    delivered: { done: number, incomplete: number, waiting: number, total: number }
    sections: number
    sections_done: number
    /** Todo hecho y avisado: la página pasa al en vivo */
    complete: boolean
    /** delivered.done / total: el número grande de la página (opcional: la API de antes no lo manda) */
    percent_delivered?: number | null
}

export interface ProductionNow {
    /** `warn` (dic-2026): espera revisión o va sin avance */
    tone: 'bad' | 'run' | 'wait' | 'you' | 'warn'
    title: string
    text: string
    section: string
    /** Desde cuándo está así */
    since?: string | null
    /** true = detenido: va arriba y nunca plegado */
    stopped?: boolean
}

export interface OperationProduction {
    period: string
    summary: ProductionSummary
    sections: ProductionSection[]
    now: ProductionNow[]
    live_reports: ProductionReport[]
}

/** `GET posts/operation/samples`: el arte revisado del cierre, por sección (se pide al abrirla). */
export interface ProductionSamples {
    period: string
    checked_at: string | null
    sections: Record<string, { title: string, group: string, note: string, image: string, format?: string }[]>
}
