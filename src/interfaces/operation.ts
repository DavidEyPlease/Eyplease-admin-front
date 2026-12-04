import { DeliveryStatus, LaneCell } from './deliveries'

/** Operación (`GET /posts/operation`): si salió cada entrega del cierre y cada carril en vivo, quién la hizo, sus diseños y los motores. */

export type OperationTone = 'ok' | 'plain' | 'warn' | 'bad'

export interface OperationStatus {
    code: string
    tone: OperationTone
    label: string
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
    status: OperationStatus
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
    status: { code: string, tone: ProductionTone, label: string }
    notes: { tone: ProductionNoteTone, text: string }[]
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
}

export interface ProductionNow {
    tone: 'bad' | 'run' | 'wait' | 'you'
    title: string
    text: string
    section: string
}

/** Un agente con llave de Producción (la llave sólo se ve al crearla). */
export interface ProductionAgentKey {
    id: string
    agent: string
    label: string
    key_hint: string
    active: boolean
    created_at: string | null
    last_used_at: string | null
    revoked_at: string | null
    last_report_at: string | null
    reports: number
}

export interface OperationProduction {
    period: string
    summary: ProductionSummary
    sections: ProductionSection[]
    now: ProductionNow[]
    live_reports: ProductionReport[]
    agents: ProductionAgentKey[]
}

/** `GET posts/operation/samples`: el arte revisado del cierre, por sección (se pide al abrirla). */
export interface ProductionSamples {
    period: string
    checked_at: string | null
    sections: Record<string, { title: string, group: string, note: string, image: string, format?: string }[]>
}
