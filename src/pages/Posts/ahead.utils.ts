import { AheadArtifact, AheadFormatState, MonthPrepItem, MonthPrepPart, MonthPrepResponse } from '@/interfaces/monthAhead'
import { ITemplate } from '@/interfaces/templates'
import { formatsOf } from '@/pages/Templates/Posts/lib'

/**
 * Adelantar el mes (Operación, 16-dic-2026). David: «comenzar a adelantar enero… ir subiendo los diseños… para que el día 1
 * ya estemos con un paso adelante». La fuente es «Preparar el mes» (MonthPrepService: lo que cada carril del motor pedirá
 * ese mes); aquí se cruza con la lista de plantillas para enseñar su arte y saber si una ya se subió pero sigue apagada.
 * Todo sale del mes que viene calculado al día: en enero ofrece febrero sin tocar código.
 */

const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']

export const monthName = (month: number) => MONTHS[(month - 1 + 12) % 12]

/** «2027-01»: el mes que viene, por la fecha de México del navegador */
export const nextPeriod = (today = new Date()) => {
    const next = new Date(today.getFullYear(), today.getMonth() + 1, 1)
    return `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}`
}

export const periodParts = (period: string) => {
    const [year, month] = period.split('-').map(Number)
    return { year, month }
}

/** Distancia (en meses) de un `month` de plantilla al mes que se prepara: 0 el mismo, -1 el anterior (el cierre) */
const offsetOf = (month: number, target: number) => ((month - target + 18) % 12) - 6

/** El primer día del mes al que sirve un diseño (el cierre de diciembre sirve a diciembre de 2026, no al de 2027) */
export const servedStart = (part: Pick<MonthPrepPart, 'month'>, period: string) => {
    const { year, month } = periodParts(period)
    return new Date(year, month - 1 + offsetOf(part.month, month), 1)
}

/**
 * Igual que la API (MonthPrepService::STALE_MONTHS): una plantilla creada más de 5 meses antes del mes al que sirve es «la
 * del año pasado». El `month` de las plantillas no trae año.
 */
const STALE_MONTHS = 5

export const isFreshFor = (template: Pick<ITemplate, 'created_at'>, part: Pick<MonthPrepPart, 'month'>, period: string) => {
    const start = servedStart(part, period)
    const cutoff = new Date(start.getFullYear(), start.getMonth() - STALE_MONTHS, 1)
    return new Date(template.created_at).getTime() >= cutoff.getTime()
}

type Meta = { country?: string, audience?: string, template_key?: string }

/** Para quién es una plantilla, con las mismas llaves que la API: México, Colombia o el Plan Área */
export const scopeOfTemplate = (template: ITemplate) => {
    const meta = (template.metadata ?? {}) as Meta
    if (meta.audience === 'area') return 'area'
    return (meta.country ?? '').toUpperCase() === 'COL' ? 'col' : 'mx'
}

/** Las plantillas de un diseño (sección, subgrupo, mes y alcance), encendidas o no; la más nueva primero */
export const templatesOfPart = (part: MonthPrepPart, templates: ITemplate[]) => templates
    .filter(template => template.template_group === part.section
        && (template.template_subgroup || null) === (part.sub_section || null)
        && Number(template.month) === part.month
        && scopeOfTemplate(template) === part.scope)
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())

export const ARTIFACTS: Array<{ key: AheadArtifact, label: string }> = [
    { key: 'image', label: 'Vertical' },
    { key: 'image_square', label: 'Cuadrada' },
    { key: 'video', label: 'Video' },
]

/**
 * Cómo está un formato para la página:
 *  - `ready`: el motor ya la encuentra y es de este año (o se marcó a mano).
 *  - `uploaded`: hay una nueva con ese formato, pero apagada (o sin acomodo todavía): falta encenderla.
 *  - `stale`: lo único que encuentra el motor es la del año pasado.
 *  - `missing`: no hay nada.
 *  - `none`: ese diseño no lleva ese formato.
 */
export type FormatView = 'ready' | 'uploaded' | 'stale' | 'missing' | 'none'

export interface PartView {
    part: MonthPrepPart
    formats: Record<AheadArtifact, FormatView>
    /** La peor de sus formatos, para ordenar: lo que falta, primero */
    status: FormatView | 'skipped'
    /** Las nuevas (de este año) y la que toma el motor si es la del año pasado */
    fresh: ITemplate[]
    stale: ITemplate[]
    /** Subirla encendida cambiaría lo que sale HOY: el cierre vive en el mes del reporte, junto al en vivo de ese mes */
    risky: boolean
    /** Es el diseño del mes en curso que el mes que viene sigue usando (la Bienvenida de las que entran tarde) */
    carried: boolean
    manual: boolean
}

const RANK: Record<PartView['status'], number> = { missing: 0, stale: 1, uploaded: 2, ready: 3, none: 4, skipped: 5 }
export const rankOf = (status: PartView['status']) => RANK[status]

export const viewOfPart = (part: MonthPrepPart, templates: ITemplate[], period: string): PartView => {
    const all = templatesOfPart(part, templates)
    const fresh = all.filter(template => isFreshFor(template, part, period))
    const picked = new Set(Object.values(part.templates ?? {}).filter(Boolean))
    const stale = all.filter(template => !fresh.includes(template) && (template.active || picked.has(template.id)))
    const manual = part.mark?.state === 'done'

    const formats = Object.fromEntries(ARTIFACTS.map(({ key }) => {
        const api: AheadFormatState = part.formats?.[key] ?? 'off'
        let view: FormatView
        if (api === 'off') view = 'none'
        else if (api === 'ready' || manual) view = 'ready'
        else if (fresh.some(template => formatsOf(template).includes(key))) view = 'uploaded'
        else if (api === 'stale') view = 'stale'
        else view = 'missing'
        return [key, view]
    })) as Record<AheadArtifact, FormatView>

    const asked = Object.values(formats).filter(view => view !== 'none')
    const status: PartView['status'] = part.mark?.state === 'skip'
        ? 'skipped'
        : asked.length === 0 ? 'none' : asked.reduce((worst, view) => (RANK[view] < RANK[worst] ? view : worst), 'ready' as FormatView)

    const target = periodParts(period).month
    return {
        part, formats, status, fresh, stale, manual,
        risky: !!part.shares_live && part.closing,
        carried: !part.closing && part.month !== target,
    }
}

/** Los nombres que la API repite («Cumpleaños» es también el de Zermat) */
const TITLES: Record<string, string> = { 'posts:zermat_birthday': 'Cumpleaños de Zermat' }

/** Una caja de la línea: una sección (Estrellas, Cuadro de Honor…) dentro de un bloque (cierre o en vivo) */
export interface SectionView {
    id: string
    title: string
    when: string
    parts: PartView[]
    status: PartView['status']
    ready: number
    total: number
}

/**
 * Los diseños del mes partidos en dos bloques que no se mezclan (David, 4-dic-2026: «el de cierre no tiene que ir con el
 * de en vivo»): lo que pide el cierre del mes que termina y lo que pide el en vivo del que empieza. Dentro, lo que falta
 * primero.
 */
export const buildBlocks = (data: MonthPrepResponse, templates: ITemplate[]) => {
    const posts = data.groups.find(group => group.key === 'posts')?.items ?? []
    const closing: SectionView[] = []
    const live: SectionView[] = []

    posts.forEach(item => {
        const parts = (item.parts as MonthPrepPart[]).map(part => viewOfPart(part, templates, data.period))
        const add = (target: SectionView[], list: PartView[], when: string) => {
            if (!list.length) return
            const counted = list.filter(view => view.status !== 'skipped' && view.status !== 'none')
            const sorted = [...list].sort((a, b) => RANK[a.status] - RANK[b.status] || a.part.order - b.part.order)
            target.push({
                id: `${item.key}:${when}`,
                title: TITLES[item.key] ?? item.title,
                when,
                parts: sorted,
                status: counted.length ? counted.reduce((worst, view) => (RANK[view.status] < RANK[worst] ? view.status : worst), 'ready' as PartView['status']) : 'skipped',
                ready: counted.filter(view => view.status === 'ready').length,
                total: counted.length,
            })
        }
        add(closing, parts.filter(view => view.part.closing), 'closing')
        add(live, parts.filter(view => !view.part.closing), 'live')
    })

    const order = (a: SectionView, b: SectionView) => RANK[a.status] - RANK[b.status] || (b.total - b.ready) - (a.total - a.ready)
    closing.sort(order)
    live.sort(order)

    return { closing, live }
}

export const countParts = (sections: SectionView[]) => {
    const parts = sections.flatMap(section => section.parts).filter(view => view.status !== 'skipped' && view.status !== 'none')
    return {
        total: parts.length,
        ready: parts.filter(view => view.status === 'ready').length,
        uploaded: parts.filter(view => view.status === 'uploaded').length,
        stale: parts.filter(view => view.status === 'stale').length,
        missing: parts.filter(view => view.status === 'missing').length,
    }
}

/** Por formato: de los diseños que lo llevan, en cuántos ya está */
export const countFormats = (sections: SectionView[]) => Object.fromEntries(ARTIFACTS.map(({ key }) => {
    const views = sections.flatMap(section => section.parts).filter(view => view.status !== 'skipped').map(view => view.formats[key]).filter(view => view !== 'none')
    return [key, { ready: views.filter(view => view === 'ready').length, total: views.length }]
})) as Record<AheadArtifact, { ready: number, total: number }>

/** Quién la hace cuando no es el motor con la plantilla (ConsultantImageAgent::LANES, AreaHonorImages, el cierre de Círculo Rosa) */
export const AGENT_TEXT: Record<string, string> = {
    ordenantes: 'La hace Sol (agente de imágenes) sobre la base de Astra',
    circulo_rosa: 'La hace Sol (agente de imágenes) sobre la base de Astra',
    bienvenida: 'La hace Sol (agente de imágenes) sobre la base de Astra',
    iniciadora: 'La hace Sol (agente de imágenes) sobre la base de Astra',
    perlas: 'La hace Sol (agente de imágenes) sobre la base de Astra',
    honor_area: 'La arma el agente del Cuadro de Honor del Área con las maestras del mes',
    cierre_circulo_rosa: 'El cierre lo hace el agente de piezas con el arte de Astra',
}

export const agentText = (agent?: string | null) => (agent ? AGENT_TEXT[agent] ?? 'La hace un agente, no el motor con la plantilla' : null)

/** Los renglones de «Lo demás del mes» (boletín, Biblioteca, revistas) que se enseñan */
export const otherItems = (data: MonthPrepResponse): MonthPrepItem[] => data.groups
    .filter(group => group.key === 'newsletter' || group.key === 'content')
    .flatMap(group => group.items)

/**
 * Lo que NO se puede dejar encendido antes del día 1 (comprobado en el código el 16-dic-2026). La página lo dice junto a
 * cada renglón; las demás cosas se suben ya.
 */
export const OTHER_CAUTION: Record<string, string> = {
    // La app de la clienta abre el boletín con la MÁS NUEVA de las plantillas encendidas (UtilsService::getActiveTemplates)
    'newsletter:template': 'Súbela apagada. Si la enciendes antes del día 1, la app ya la ofrece como la nueva para el boletín de este mes.',
    'newsletter:dynamic': 'La versión interactiva va con la plantilla: queda lista cuando se enciende la del boletín.',
    // Las tareas salen por su fecha de publicación
    'content:library': 'Se programa ya: cada pieza sale en su fecha.',
    // Una capacitación encendida se ve de inmediato (no tiene fecha de publicación)
    'content:enterate': 'Prepárala apagada y enciéndela el día 1: encendida se ve en cuanto se guarda.',
    'content:magazines': 'Se carga ya: cada revista dice desde qué día vale.',
}
