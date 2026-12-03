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
    live: OperationLane[]
    engines: OperationEngine[]
    /** Qué tan lleno está el disco temporal del servidor, en por ciento */
    tmp: number | null
    alerts: OperationAlert[]
}
