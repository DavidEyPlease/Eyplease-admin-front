import { Company } from "@/constants/companies"

/** Entregas del mes (`GET /posts/deliveries`): el cierre, los carriles en vivo y las clientas por poner al corriente. */

export type DeliveryTone = 'ok' | 'plain' | 'warn' | 'bad'

export interface DeliveryStatus {
    code: 'done' | 'running' | 'none' | 'auto' | 'waiting' | 'ready' | 'late' | 'leftover' | 'no_design'
    tone: DeliveryTone
    label: string
    /** Piezas sin plantilla del mes (se avisa aparte aunque la entrega vaya bien) */
    no_design: number
    days?: number
}

export interface ClosingDelivery {
    key: string
    name: string
    mode: 'auto' | 'manual'
    when: string
    sections: string[]
    pieces: number
    clients: number
    /** Piezas por día (hora de México) */
    by_day: Record<string, number>
    /** Lanzamientos a mano para todas (no los de una sola clienta) */
    launches: Array<{ date: string, runs: number, jobs: number }>
    active_runs: number
    pending: number
    pending_no_design: number
    pending_paused: number
    ready_since: string | null
    snapshot_at: string | null
    status: DeliveryStatus
}

export interface ClosingReports {
    total: number
    ready_on: string | null
    sections: Array<{ key: string, name: string, done: number, expected: number }>
    missing: Array<{ client_id: string, account: string, name: string, reports: string[] }>
    status: { tone: DeliveryTone, label: string }
}

/** ran = corrió (con o sin piezas) · missing = no corrió · unknown = sin dato (antes de que los carriles dejaran registro vacío) · later = todavía no es su hora · off = no le toca ese día */
/** `closing`: ese día la corrida del Cuadro de Honor en vivo entregó el cierre del mes pasado (no su en vivo) */
export type LaneState = 'ran' | 'closing' | 'missing' | 'unknown' | 'later' | 'off'

/** Qué pasó ese día en un carril en vivo (PLAN §3). `no_design` = arrancó y se detuvo porque no hay diseño del mes */
export type LaneOutcome = 'out' | 'partial' | 'empty' | 'no_design' | 'failed' | 'not_run' | 'closing' | 'later' | 'off'

export interface LaneCell {
    state: LaneState
    pieces?: number
    failed?: number
    at?: string | null
    /** Campos nuevos (dic-2026), opcionales: */
    outcome?: LaneOutcome
    /** Piezas omitidas por falta de diseño */
    skipped?: number
    /** «No hay diseño de diciembre encendido», «Le falta el video» */
    reason?: string | null
}

export interface LiveLane {
    key: string
    time: string
    name: string
    note: string
    alert: boolean
    cells: Record<string, LaneCell>
}

export type ClientCheckKey = 'robot' | 'closing' | 'daily' | 'pieces' | 'library'

export interface ClientCheck {
    state: 'ok' | 'missing' | 'wait' | 'na'
    text: string
    tasks?: number[]
    closing?: number
    live?: number
}

export interface DeliveryClient {
    client_id: string
    account: string
    name: string
    plan: string
    country: string
    /** Su empresa. Opcional porque la API todavía no lo manda; sin él es Mary Kay */
    company?: Company
    reasons: Array<{ code: 'new' | 'back' | 'promo' | 'reports', label: string, at: string | null }>
    since: string | null
    checks: Record<ClientCheckKey, ClientCheck>
    missing: ClientCheckKey[]
    ok: boolean
}

export interface DeliveryAlert {
    id: string
    tone: 'warn' | 'bad'
    /** `month_prep`: lo que falta para el mes que viene (Preparar el mes), desde el día 20 */
    block: 'closing' | 'live' | 'clients' | 'month_prep'
    title: string
    text: string
}

export interface DeliveriesResponse {
    period: string
    closing_of: string
    today: string
    generated_at: string
    days: string[]
    empty_runs_since: string
    reports: ClosingReports
    closing: ClosingDelivery[]
    live: LiveLane[]
    clients: DeliveryClient[]
    alerts: DeliveryAlert[]
}

export interface DeliveryAlertsResponse {
    generated_at: string
    alerts: DeliveryAlert[]
}
