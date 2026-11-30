/** Lo que el Inicio nuevo le pide a /admin/pulse: el calendario de carriles y las piezas de hoy. */

export type LaneKind = 'robot' | 'reports' | 'publishing' | 'live'

export interface PulseLane {
    /** "HH:mm", hora de México */
    time: string
    /** Clave del carril tal como la registran las corridas (`early`, `live_stars`, `birthdays`…) */
    key: string
    label: string
    hint: string
    kind: LaneKind
    /** Secciones de publicación cuyas piezas nacen en este carril */
    sections: string[]
}

export interface PulsePieces {
    section_key: string
    section_name: string
    /** Nacieron de un carril en vivo (no del lote del cierre) */
    live: boolean
    posts: number
    clients: number
    last_at: string | null
    thumbs: string[]
}

/** Una vuelta de HOY del robot del portal de otra empresa (Zermat: Mi Negocio). Mary Kay no: su robot va aparte. */
export interface PortalRun {
    id: string
    /** El carril del calendario al que corresponde (`zermat_robot_0700`…) o `<empresa>_robot_manual` si fue a mano */
    lane: string
    account: string | null
    name: string | null
    trigger: 'programada' | 'reintento' | string
    started_at: string
    finished_at: string | null
    status: 'ok' | 'failed' | 'login_rejected' | string
    message: string | null
    summary: {
        people?: number | null
        bought_month?: number | null
        active_month?: number | null
        new_month?: number | null
        created?: number
        deactivated?: number
        rank_ups?: number
        boletin?: Record<string, string>
    } | null
}

/** Cómo le fue hoy a un carril del robot: salió bien, falló, o falló y otra vuelta posterior ya lo recuperó */
export interface LaneNote {
    state: 'ok' | 'bad' | 'recovered'
    note: string
}

export interface AdminPulse {
    date: string
    schedule: PulseLane[]
    pieces: PulsePieces[]
    /** Sólo otra empresa con portal propio (Zermat); en Mary Kay viene vacío */
    portal_runs?: PortalRun[]
}
