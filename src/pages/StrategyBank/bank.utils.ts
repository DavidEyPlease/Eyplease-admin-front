import { StrategyCountry, StrategyGapItem, StrategyImage, StrategyImageKind, StrategyImageStatus } from '@/interfaces/strategyBank'

/* ── Nombres de producto: el mismo empate que hace la API ─────────────────────────────────────────────────────── */

const ascii = (text: string) => text.normalize('NFD').replace(/[̀-ͯ]/g, '')

/** Como lo enseña la estrategia: sin «Mary Kay», sin ® y sin «de Edición Especial» (ConsultantStrategyService::short). */
export const shortName = (name: string) => name
    .replace(/\s*Mary Kay\s*®?/gu, ' ')
    .replace(/\s*de Edición (Especial|Limitada)/gu, '')
    .replace(/®/g, '')
    .replace(/\s+/gu, ' ')
    .trim()

/** La llave del producto (StrategyLibraryService::normalize sobre el nombre corto). */
export const productKeyOf = (name: string) => {
    let base = shortName(name)
    base = base.replace(/\s*¡?\s*AL\s+\d+\s*%\s+DE\s+DESCUENTO\s*!?/giu, '')
    base = base.replace(/\s+\d+\s*%\s*OFF\b/giu, '')
    base = base.replace(/\s+(de\s+)?Edici[oó]n\s+(Limitada|Especial)\b/giu, '')
    base = base.replace(/^(\S+(?:\s+\S+)+?)\s+tono\s+.+$/iu, '$1')
    base = base.replace(/\s*\([^)]*\)\s*$/u, '')
    return ascii(base).toLowerCase().replace(/\s+/g, ' ').trim()
}

/* ── El producto que propone el nombre del archivo ────────────────────────────────────────────────────────────── */

const STOP = new Set([
    'de', 'del', 'la', 'el', 'los', 'las', 'para', 'con', 'y', 'en', 'a', 'al', 'mk', 'mary', 'kay', 'astra', 'version',
    'ver', 'final', 'img', 'imagen', 'lamina', 'copy', 'copia', 'tanda', 'lote', 'jpg', 'jpeg', 'png', 'webp', 'nuevo', 'nueva',
    'ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic', 'enero', 'febrero', 'marzo', 'abril',
    'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre', 'vertical', 'story', 'historia',
])

const tokens = (text: string) => ascii(text.toLowerCase())
    .replace(/\.[a-z0-9]{2,4}$/, '')
    .split(/[^a-z0-9]+/)
    .filter(token => token.length > 1 && !STOP.has(token) && !/^\d+$/.test(token) && !/^v\d+$/.test(token) && !/^\d+x\d+$/.test(token))

const sameWord = (a: string, b: string) => a === b || (a.length >= 4 && b.length >= 4 && (a.startsWith(b) || b.startsWith(a)))

export interface ProductOption {
    key: string
    name: string
    /** Cuántas cuentas lo tienen en existencia (0 = nadie, o no está en el tablero) */
    accounts: number
    /** Versiones vigentes */
    versions: number
    skus: string[]
    inStock: boolean
}

/**
 * Propone el producto de una imagen por el nombre de su archivo («balsamo-labios-color_v2.png» → «Bálsamo para Labios
 * con Color»). Sólo propone si el parecido es claro; si dos empatan, el que más cuentas tienen.
 */
export const suggestProduct = (fileName: string, options: ProductOption[]): ProductOption | null => {
    const fileTokens = tokens(fileName)
    if (!fileTokens.length) return null
    let best: { option: ProductOption, score: number } | null = null
    for (const option of options) {
        const optionTokens = tokens(option.name)
        if (!optionTokens.length) continue
        const matched = optionTokens.filter(token => fileTokens.some(word => sameWord(word, token))).length
        if (!matched) continue
        const fileMatched = fileTokens.filter(word => optionTokens.some(token => sameWord(word, token))).length
        // Qué tanto del producto está en el archivo y qué tanto del archivo es el producto
        const score = (matched / optionTokens.length) * 0.65 + (fileMatched / fileTokens.length) * 0.35
        if (!best || score > best.score + 0.001 || (Math.abs(score - best.score) <= 0.001 && option.accounts > best.option.accounts)) {
            best = { option, score }
        }
    }
    return best && best.score >= 0.62 ? best.option : null
}

/** Busca productos por lo que se teclea (todas las palabras, en cualquier orden). */
export const searchProducts = (query: string, options: ProductOption[], limit = 40) => {
    const words = ascii(query.toLowerCase()).split(/\s+/).filter(Boolean)
    if (!words.length) return options.slice(0, limit)
    return options.filter(option => words.every(word => option.key.includes(word) || option.skus.some(sku => sku.includes(word)))).slice(0, limit)
}

/** Los productos para escoger: los del tablero de huecos y los que ya están en el banco (aunque nadie los tenga hoy). */
export const productOptions = (gaps: StrategyGapItem[], images: StrategyImage[]): ProductOption[] => {
    const byKey = new Map<string, ProductOption>()
    gaps.forEach(item => byKey.set(item.product_key, {
        key: item.product_key, name: item.name, accounts: item.accounts, versions: item.versions, skus: item.skus, inStock: item.accounts > 0,
    }))
    images.forEach(image => {
        if (!image.product_key || !image.product_name || byKey.has(image.product_key)) return
        const versions = images.filter(other => other.product_key === image.product_key && other.status === 'active').length
        byKey.set(image.product_key, { key: image.product_key, name: image.product_name, accounts: 0, versions, skus: image.skus, inStock: false })
    })
    return [...byKey.values()].sort((a, b) => b.accounts - a.accounts || a.name.localeCompare(b.name, 'es'))
}

/* ── Textos ───────────────────────────────────────────────────────────────────────────────────────────────────── */

export const STATUS: Record<StrategyImageStatus, { label: string, tone: 'ok' | 'plain' | 'warn' | 'off', hint: string }> = {
    active: { label: 'Vigente', tone: 'ok', hint: 'Les sale a las clientas' },
    scheduled: { label: 'Programada', tone: 'plain', hint: 'Sale sola en su fecha' },
    expired: { label: 'Vencida', tone: 'warn', hint: 'Pasó su vigencia: ya no sale' },
    inactive: { label: 'Apagada', tone: 'off', hint: 'La apagaron: no sale, pero se puede volver a encender' },
}
export const STATUS_ORDER: StrategyImageStatus[] = ['active', 'scheduled', 'expired', 'inactive']

export const KIND_LABEL: Record<StrategyImageKind, string> = {
    product: 'Producto',
    howto: 'Cómo se usa',
    cover: 'Portada',
    idea: 'Portada de idea',
}

export const SLOT_LABEL: Record<string, string> = { navidad: 'Navidad', buen_fin: 'Buen Fin', duo: 'Dúo' }

export const slotLabel = (slot: string | null) => {
    if (!slot) return ''
    if (slot.startsWith('idea:')) return `Idea: ${slot.slice(5).replace(/_/g, ' ')}`
    return SLOT_LABEL[slot] ?? slot.replace(/_/g, ' ')
}

/** Cómo se nombra una lámina: su producto, o de qué es la portada. */
export const imageName = (image: Pick<StrategyImage, 'kind' | 'product_name' | 'title' | 'slot'>) =>
    image.product_name || image.title || (image.slot ? `Portada · ${slotLabel(image.slot)}` : 'Lámina sin nombre')

export const COUNTRY_LABEL: Record<StrategyCountry, string> = { MEX: 'México', COL: 'Colombia' }

/** «2026-12» → «Diciembre 2026»; «lote4» → «Lote 4»; lo demás, como viene. */
export const batchLabel = (batch: string | null) => {
    if (!batch) return 'Sin tanda'
    const month = /^(\d{4})-(\d{2})$/.exec(batch)
    if (month) {
        const label = new Date(Number(month[1]), Number(month[2]) - 1, 15).toLocaleDateString('es-MX', { month: 'long', year: 'numeric' }).replace(' de ', ' ')
        return label.charAt(0).toUpperCase() + label.slice(1)
    }
    const lot = /^lote\s*(\d+)$/i.exec(batch)
    if (lot) return `Lote ${lot[1]}`
    if (batch === 'buen_fin') return 'Buen Fin'
    return batch.replace(/_/g, ' ')
}

/* ── Fechas (todas en hora de México, como las guarda la API) ─────────────────────────────────────────────────── */

const TZ = 'America/Mexico_City'

const partsOf = (date: Date) => {
    const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
        .formatToParts(date).map(part => [part.type, part.value]))
    return parts as Record<'year' | 'month' | 'day' | 'hour' | 'minute', string>
}

/** La tanda del mes en curso, como la pone la API por omisión: «2026-12». */
export const currentBatch = () => { const p = partsOf(new Date()); return `${p.year}-${p.month}` }

/** Hoy en México: «2026-12-07». */
export const todayMx = () => { const p = partsOf(new Date()); return `${p.year}-${p.month}-${p.day}` }

/** ISO → valor de un `<input type="datetime-local">` en hora de México. */
export const isoToLocalInput = (iso: string | null) => {
    if (!iso) return ''
    const p = partsOf(new Date(iso))
    return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`
}

/** Valor del `<input type="datetime-local">` → lo que pide la API («2026-12-08 09:00», hora de México). */
export const localInputToApi = (value: string) => value ? value.replace('T', ' ').slice(0, 16) : null

export const dayLabel = (iso: string | null, withYear = false) => {
    if (!iso) return '—'
    const date = /^\d{4}-\d{2}-\d{2}$/.test(iso) ? new Date(`${iso}T12:00:00`) : new Date(iso)
    return date.toLocaleDateString('es-MX', { timeZone: TZ, day: 'numeric', month: 'short', ...(withYear ? { year: 'numeric' } : {}) }).replace('.', '')
}

export const dateTimeLabel = (iso: string | null) => {
    if (!iso) return '—'
    return new Date(iso).toLocaleString('es-MX', { timeZone: TZ, day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }).replace('.', '')
}

/** «hace 3 días», «hace 2 meses» */
export const agoLabel = (iso: string | null) => {
    if (!iso) return ''
    const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000)
    if (days < 0) return `en ${Math.abs(days) === 1 ? '1 día' : `${Math.abs(days)} días`}`
    if (days === 0) return 'hoy'
    if (days === 1) return 'ayer'
    if (days < 45) return `hace ${days} días`
    const months = Math.round(days / 30)
    return `hace ${months} ${months === 1 ? 'mes' : 'meses'}`
}

export const num = (value: number | null | undefined) => (value ?? 0).toLocaleString('es-MX')
export const money = (value: number | null | undefined) => `$${Math.round(value ?? 0).toLocaleString('es-MX')}`
export const sizeLabel = (bytes: number | null | undefined) => !bytes ? '' : bytes >= 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.round(bytes / 1024)} KB`

/** La medida que espera la API (vertical 9:16). Avisa, no bloquea. */
export const sizeWarning = (width: number | null | undefined, height: number | null | undefined) => {
    if (!width || !height) return null
    if (Math.abs(width / height - 1080 / 1920) > 0.01) return `Mide ${width}×${height}: no es vertical como 1080×1920. El logo se estampa pensando en esa medida.`
    if (width !== 1080) return `Mide ${width}×${height}: la proporción está bien, pero lo esperado es 1080×1920.`
    return null
}

/** El mensaje que manda la API cuando dice que no (`{ message }`), o uno genérico. */
export const errorText = (error: unknown, fallback = 'No se pudo completar') =>
    (typeof error === 'object' && error && 'message' in error && typeof error.message === 'string' && error.message) || fallback

/** Para el nombre del archivo en S3: sólo minúsculas, números y guiones. */
export const fileSlug = (text: string) => ascii(text.toLowerCase()).replace(/\.[a-z0-9]{2,4}$/, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'lamina'

/* ── Filtros del banco ─────────────────────────────────────────────────────────────────────────────────────────── */

export interface BankFilters {
    query: string
    status: StrategyImageStatus | 'all'
    batch: string
    kind: StrategyImageKind | ''
    country: StrategyCountry | ''
    view: 'cards' | 'products'
}
export const EMPTY_FILTERS: BankFilters = { query: '', status: 'all', batch: '', kind: '', country: '', view: 'cards' }
