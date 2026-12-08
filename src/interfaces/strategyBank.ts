/** Banco de «Tu estrategia» (API `admin/strategy-images`, 7-dic-2026). Ver docs/banco-estrategia.md de la API. */

export type StrategyImageKind = 'product' | 'cover' | 'idea' | 'howto'
export type StrategyImageStatus = 'active' | 'scheduled' | 'expired' | 'inactive'
export type StrategyCountry = 'MEX' | 'COL'

export interface StrategyUsageWeek {
    /** El lunes de esa semana (YYYY-MM-DD) */
    week: string
    served: number
    shared: number
}

export interface StrategyImage {
    id: string
    key: string
    kind: StrategyImageKind
    product_name: string | null
    product_key: string | null
    skus: string[]
    slot: string | null
    moment: string | null
    title: string | null
    company: string
    country: StrategyCountry | null
    batch: string | null
    published_at: string | null
    valid_from: string | null
    valid_until: string | null
    active: boolean
    status: StrategyImageStatus
    is_new: boolean
    source: string | null
    width: number | null
    height: number | null
    bytes: number | null
    notes: string | null
    /** Firmada, vale 60 minutos, sin logo */
    thumbnail_url: string
    created_at: string | null
    /** Sólo en la lista: cuántas versiones vigentes tiene su producto */
    product_versions?: number | null
    /** Sólo en la lista: uso de las últimas semanas (la más reciente primero) */
    usage?: { served: number, shared: number, weeks: StrategyUsageWeek[] }
}

export interface StrategyImagesPage {
    current_page: number
    per_page: number
    total_items: number
    last_page: number
    is_last_page: boolean
    items: StrategyImage[]
}

export interface StrategyGapItem {
    product_key: string
    name: string
    accounts: number
    units: number
    value: number
    countries: StrategyCountry[]
    skus: string[]
    versions: number
    scheduled: number
    last_published_at: string | null
    official_photo_url: string | null
}

export interface StrategyGaps {
    generated_at: string
    country: StrategyCountry | null
    totals: { products: number, without_image: number, with_one: number, with_more: number, coverage: number | null }
    items: StrategyGapItem[]
}

/** Lo que se manda al cargar (POST) o editar (PUT; todo opcional y sin `file_uri`) */
export interface StrategyImageBody {
    file_uri?: string
    kind?: StrategyImageKind
    product_name?: string | null
    skus?: string[] | null
    slot?: string | null
    title?: string | null
    country?: StrategyCountry | null
    batch?: string | null
    /** Hora de México, «YYYY-MM-DD HH:mm» */
    published_at?: string | null
    valid_from?: string | null
    valid_until?: string | null
    active?: boolean
    notes?: string | null
}

export interface StrategyImageSaved {
    image: StrategyImage
    warnings: string[]
}
