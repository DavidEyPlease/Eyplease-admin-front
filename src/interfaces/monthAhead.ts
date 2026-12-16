/**
 * «Adelantar el mes» (Operación, 16-dic-2026): lo que la API de «Preparar el mes» (`GET month-prep?period=AAAA-MM`,
 * MonthPrepService) dice que pide el mes que viene. Los campos marcados «nuevo» llegan con la API de esta rama; sin ellos
 * la página cae a lo de antes (sin «del año pasado», sin quién la hace).
 */

/** Cómo está un formato de un diseño: lo encuentra el motor, sólo la del año pasado, falta, o ese diseño no lo lleva */
export type AheadFormatState = 'ready' | 'stale' | 'missing' | 'off'

export type AheadArtifact = 'image' | 'image_square' | 'video'

export interface MonthPrepMark {
    state: 'done' | 'skip'
    note: string | null
    by: string | null
    at: string
}

/** Un diseño (sección · subgrupo · mes · alcance) con sus formatos */
export interface MonthPrepPart {
    key: string
    label: string
    /** Lo pide un carril del CIERRE (vive en el mes del reporte) */
    closing: boolean
    moment: string
    month: number
    scope: 'mx' | 'col' | 'area' | string
    scope_label: string | null
    formats: Partial<Record<AheadArtifact, AheadFormatState>>
    ready: boolean
    section: string
    sub_section: string | null
    order: number
    /** nuevo: la plantilla que toma el motor en cada formato */
    templates?: Partial<Record<AheadArtifact, string | null>>
    template_at?: Partial<Record<AheadArtifact, string | null>>
    /** nuevo: lo único que hay es la del año pasado */
    stale?: boolean
    /** nuevo: el en vivo de HOY usa este mismo apartado (subirla encendida cambia lo de hoy) */
    shares_live?: boolean
    /** nuevo: la hace un agente y no el motor (ordenantes, circulo_rosa, bienvenida, iniciadora, perlas, honor_area, cierre_circulo_rosa) */
    agent?: string | null
    /** nuevo: marca a mano «Ya está» / «No va» de esta pieza (llave `part:<key>`) */
    mark?: MonthPrepMark | null
    auto_ready?: boolean
}

export interface MonthPrepItem {
    key: string
    title: string
    detail: string
    when?: string
    state: 'ready' | 'partial' | 'missing' | 'skipped'
    source: 'auto' | 'manual' | 'custom'
    can_mark_done: boolean
    section_keys?: string[]
    parts: MonthPrepPart[] | Array<{ key: string, label: string, ready: boolean, scope?: string }>
    mark?: MonthPrepMark | null
    auto_state?: string | null
}

export interface MonthPrepGroup {
    key: 'posts' | 'newsletter' | 'content' | 'custom' | string
    title: string
    subtitle: string | null
    items: MonthPrepItem[]
}

export interface MonthPrepResponse {
    period: string
    label: string
    current_label: string
    days_left: number
    computed_at: string
    groups: MonthPrepGroup[]
    summary?: { total: number, ready: number, partial: number, missing: number, skipped: number }
}
