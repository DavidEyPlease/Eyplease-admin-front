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
export const templatesOfPart = (part: MonthPrepPart, templates: ITemplate[]) => {
    // Las que el motor ya toma entran aunque sean de todo el año (`month` vacío, como Estrellas del Área)
    const picked = new Set(Object.values(part.templates ?? {}).filter(Boolean))
    return templates.filter(template => picked.has(template.id) || (template.template_group === part.section
        && (template.template_subgroup || null) === (part.sub_section || null)
        && Number(template.month) === part.month
        && scopeOfTemplate(template) === part.scope))
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
}

/**
 * Los formatos que una plantilla ya tiene subidos, encendidos o no. Las que se montan por adelantado nacen con la plantilla
 * Y sus formatos apagados (los aniversarios de la Nacional de enero): con `formatsOf`, que sólo cuenta los encendidos, la
 * página decía «Falta · Subir la vertical» de un diseño que ya estaba completo y sólo esperaba que lo encendieran.
 */
const uploadedFormatsOf = (template: ITemplate) => {
    const kinds = (template.variants ?? []).map(variant => variant.kind as string)
    return kinds.length ? kinds : formatsOf(template) as string[]
}

/**
 * Cumpleaños y aniversarios «de la Nacional» son DOS diseños y la API los llama igual («Nacional»): el de las Nacionales
 * y el de las Directoras del Plan Área, que no pueden firmar como Nacional. David, 29-dic-2026: «¿por qué me sale nacional…
 * y otra vez nacional?… el que no dice como nacional, sino como directora… dejarlo un poquito mejor claro».
 */
const NATIONAL_GREETINGS = new Set(['national_birthdays', 'national_anniversaries'])

/** El nombre de un diseño en la página y, si hace falta, a quién le sale y cómo firma */
export const nameOfPart = (part: MonthPrepPart): { name: string, who: string | null } => {
    if (!NATIONAL_GREETINGS.has(part.section)) return { name: part.label, who: null }
    return part.scope === 'area'
        ? { name: 'Del Plan Área', who: 'Dice «tu Directora», sin «Nacional»' }
        : { name: 'De la Nacional', who: 'Dice «tu Directora Nacional»' }
}

export const ARTIFACTS: Array<{ key: AheadArtifact, label: string }> = [
    { key: 'image', label: 'Vertical' },
    { key: 'image_square', label: 'Cuadrada' },
    { key: 'video', label: 'Video' },
]

/**
 * Cómo está un formato para la página:
 *  - `ready`: el motor ya la encuentra y es de este año (o se marcó a mano).
 *  - `reused`: el cierre sale con el MISMO diseño del en vivo del mes que cerró (no tiene uno propio): hay que revisar
 *    que su arte no diga cosas de en vivo («Así va…», «Posiciones al…») antes de darla por buena.
 *  - `uploaded`: hay una nueva con ese formato, pero apagada (o sin acomodo todavía): falta encenderla.
 *  - `stale`: lo único que encuentra el motor es la del año pasado.
 *  - `missing`: no hay nada.
 *  - `none`: ese diseño no lleva ese formato.
 */
export type FormatView = 'ready' | 'reused' | 'uploaded' | 'stale' | 'missing' | 'none'

export interface PartView {
    part: MonthPrepPart
    formats: Record<AheadArtifact, FormatView>
    /** La peor de sus formatos, para ordenar: lo que falta, primero */
    status: FormatView | 'skipped'
    /** Las nuevas (de este año) y la que toma el motor si es la del año pasado */
    fresh: ITemplate[]
    stale: ITemplate[]
    /** El diseño propio del cierre (`ch-cierre`; en Estrellas `cierre` o `logro`) que sí tiene este cierre */
    closeDesign: ITemplate | null
    /** Su cierre sale, por diseño, con el del en vivo de su mes (Estrellas): con el diseño del mes ya está listo */
    withLive: boolean
    /** Una plantilla nueva sin clave cambiaría lo que sale HOY: el cierre vive en el mes del reporte, junto al en vivo */
    risky: boolean
    /** El cierre admite un diseño propio con la clave `ch-cierre` (el Cuadro de Honor de la unidad y el del Área) */
    closeKey: string | null
    /** Es el diseño del mes en curso que el mes que viene sigue usando (la Bienvenida de las que entran tarde) */
    carried: boolean
    /** La pieza no usa plantilla: la hace completa un agente (el cierre de Círculo Rosa) */
    agentOnly: boolean
    manual: boolean
}

const RANK: Record<PartView['status'], number> = { missing: 0, stale: 1, reused: 2, uploaded: 3, ready: 4, none: 5, skipped: 6 }
export const rankOf = (status: PartView['status']) => RANK[status]

/**
 * El diseño propio del cierre. El Cuadro de Honor de la unidad y el del Área (la Nacional y el Plan Área) lo piden con
 * `template_key_optional` (ProcessLiveHonorRollPostsJob::CIERRE_KEY: ProcessLiveNationalHonorRollPostsJob hereda de él)
 * y el del Plan Área además lo cambia al llenarlo (PostFillTemplateService::fill, sólo `audience: area`). Si el mes no
 * tiene uno encendido, el cierre sale con las del en vivo del mes que cerró.
 */
const CLOSE_KEYS: Record<string, string> = {
    honor_roll: 'ch-cierre',
    honor_roll_national: 'ch-cierre',
    // Las Estrellas sólo tienen uno propio cuando cierra el trimestre (sin cifras): `cierre` en la unidad, `logro` en el Área
    stars: 'cierre',
    national_stars: 'logro',
}
const closeKeyOf = (part: MonthPrepPart) => (part.closing ? CLOSE_KEYS[part.section] ?? null : null)

/**
 * Secciones cuyo cierre sale, por diseño, con el del en vivo de su mes. David, 29-dic-2026: «el mes tiene su propio en vivo
 * y su propio cierre: ésos son los paquetes por mes». Si el diseño del mes está, su cierre está listo: no se pide revisar.
 * El Cuadro de Honor no entra: su cierre sí lleva otro arte (`ch-cierre`) y hay que seguir pidiéndolo.
 */
const CLOSES_WITH_LIVE = new Set(['stars', 'national_stars'])

export const viewOfPart = (part: MonthPrepPart, templates: ITemplate[], period: string): PartView => {
    const all = templatesOfPart(part, templates)
    const closeKey = closeKeyOf(part)
    // El propio del cierre puede ser de todo el año (`month` vacío, como el de Estrellas del Área): la API no lo trae en
    // `part.templates` (su revisión busca sin clave), así que se busca aquí por sección, subgrupo y alcance
    const closePool = closeKey
        ? templates.filter(template => template.template_group === part.section
            && (template.template_subgroup || null) === (part.sub_section || null)
            && (Number(template.month) === part.month || !template.month)
            && scopeOfTemplate(template) === part.scope)
            .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
        : []
    const closeDesign = closePool.find(template => template.active && (template.metadata as Meta | null)?.template_key === closeKey && isFreshFor(template, part, period)) ?? null
    const fresh = all.filter(template => isFreshFor(template, part, period))
    const picked = new Set(Object.values(part.templates ?? {}).filter(Boolean))
    const stale = all.filter(template => !fresh.includes(template) && (template.active || picked.has(template.id)))
    const manual = part.mark?.state === 'done'
    const agentOnly = part.agent === 'cierre_circulo_rosa'
    const withLive = part.closing && CLOSES_WITH_LIVE.has(part.section)
    // El cierre sale con el diseño del en vivo de hoy: no es «lista» hasta que alguien revise su arte
    const reusesLive = part.closing && !!part.shares_live && !closeDesign && !withLive

    const formats = Object.fromEntries(ARTIFACTS.map(({ key }) => {
        const api: AheadFormatState = part.formats?.[key] ?? 'off'
        let view: FormatView
        if (api === 'off') view = 'none'
        else if (manual) view = 'ready'
        else if (agentOnly) view = 'missing'
        else if (api === 'ready') view = reusesLive ? 'reused' : 'ready'
        else if (fresh.some(template => uploadedFormatsOf(template).includes(key))) view = 'uploaded'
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
        part, formats, status, stale, manual, agentOnly, closeKey, withLive,
        fresh: closeDesign ? [closeDesign, ...fresh.filter(template => template !== closeDesign)] : fresh,
        closeDesign,
        risky: !!part.shares_live && part.closing,
        carried: !part.closing && part.month !== target,
    }
}

/** Los nombres que la API repite («Cumpleaños» es también el de Zermat) */
const TITLES: Record<string, string> = { 'posts:zermat_birthday': 'Cumpleaños de Zermat' }

/**
 * Cuándo sale cada cosa, contado desde el día 1 del mes que se prepara.
 *  - El en vivo sale el 1. Ordenantes y el Cuadro de Honor del Área, el 3: los días 1 y 2 siguen con el mes anterior
 *    (ProcessEarlyPostsJob::reportDate, ProcessLiveNationalHonorRollPostsJob). Cumpleaños y aniversarios, la víspera.
 *  - Los cierres automáticos salen solos desde el 1 (PostDeliveriesService::CLOSING: Cuadro de Honor 1:00 pm, el del
 *    Área 4:15 pm, Estrellas del Área 4:45 pm). Los demás se lanzan a mano cuando llega su reporte: sin día fijo.
 */
export interface Release { day: number, text: string, fixed: boolean }

const CLOSING_AUTO = new Set(['honor_roll', 'honor_roll_national', 'national_stars'])

export const releaseOf = (sectionKey: string, closing: boolean): Release => {
    if (closing) {
        return CLOSING_AUTO.has(sectionKey)
            ? { day: 1, text: 'sale sola el 1', fixed: true }
            : { day: 4, text: 'sale al llegar su reporte', fixed: false }
    }
    // Cumpleaños y aniversarios del día 1 se arman la noche anterior (la corrida de las 8 pm); el Cuadro de Honor del Área
    // sigue con el reporte de cierre los días 1 y 2 (ProcessLiveNationalHonorRollPostsJob)
    if (sectionKey === 'birthdays' || sectionKey === 'anniversaries') return { day: 0, text: 'se arma la víspera, 8 pm', fixed: true }
    return sectionKey === 'early' || sectionKey === 'honor_roll_national'
        ? { day: 3, text: 'sale el 3', fixed: true }
        : { day: 1, text: 'sale el 1', fixed: true }
}

/** Una caja de la línea: una sección (Estrellas, Cuadro de Honor…) dentro de un bloque (cierre o en vivo) */
export interface SectionView {
    id: string
    key: string
    title: string
    when: string
    release: Release
    parts: PartView[]
    status: PartView['status']
    ready: number
    total: number
}

/** Qué país se mira: Colombia ve lo suyo; México, lo suyo y lo del Plan Área (que es de México) */
export type AheadCountry = 'MEX' | 'COL'
const inCountry = (part: MonthPrepPart, country: AheadCountry) => (country === 'COL' ? part.scope === 'col' : part.scope !== 'col')

/**
 * Los diseños del mes partidos en dos bloques que no se mezclan (David, 4-dic-2026: «el de cierre no tiene que ir con el
 * de en vivo»): lo que pide el cierre del mes que termina y lo que pide el en vivo del que empieza. Dentro, primero lo que
 * sale antes y, a la par, lo que falta.
 */
export const buildBlocks = (data: MonthPrepResponse, templates: ITemplate[], country: AheadCountry = 'MEX') => {
    const posts = data.groups.find(group => group.key === 'posts')?.items ?? []
    const closing: SectionView[] = []
    const live: SectionView[] = []

    posts.forEach(item => {
        const sectionKey = item.key.replace(/^posts:/, '')
        const parts = (item.parts as MonthPrepPart[])
            .filter(part => inCountry(part, country))
            .map(part => viewOfPart(part, templates, data.period))
        const add = (target: SectionView[], list: PartView[], when: string) => {
            if (!list.length) return
            const counted = list.filter(view => view.status !== 'skipped' && view.status !== 'none')
            const sorted = [...list].sort((a, b) => RANK[a.status] - RANK[b.status] || a.part.order - b.part.order)
            target.push({
                id: `${item.key}:${when}`,
                key: sectionKey,
                title: TITLES[item.key] ?? item.title,
                when,
                release: releaseOf(sectionKey, when === 'closing'),
                parts: sorted,
                status: counted.length ? counted.reduce((worst, view) => (RANK[view.status] < RANK[worst] ? view.status : worst), 'ready' as PartView['status']) : 'skipped',
                ready: counted.filter(view => view.status === 'ready').length,
                total: counted.length,
            })
        }
        add(closing, parts.filter(view => view.part.closing), 'closing')
        add(live, parts.filter(view => !view.part.closing), 'live')
    })

    closing.sort(bySchedule)
    live.sort(bySchedule)

    return { closing, live }
}

/** Lo listo al final; lo demás, primero lo que sale antes y luego lo que más falta */
export const bySchedule = (a: SectionView, b: SectionView) => Number(a.status === 'ready') - Number(b.status === 'ready')
    || a.release.day - b.release.day
    || RANK[a.status] - RANK[b.status]
    || (b.total - b.ready) - (a.total - a.ready)

/**
 * Qué tan urgente es lo que falta, por fecha: rojo sólo si sale en 3 días o menos; ámbar si en 10 o menos; si no,
 * neutro (falta, pero hay tiempo).
 */
export type Urgency = 'bad' | 'warn' | 'calm'
export const urgencyOf = (daysLeft: number, release: Release): Urgency => {
    const days = daysLeft + release.day - 1
    return days <= 3 ? 'bad' : days <= 10 ? 'warn' : 'calm'
}

export const countParts = (sections: SectionView[]) => {
    const parts = sections.flatMap(section => section.parts).filter(view => view.status !== 'skipped' && view.status !== 'none')
    return {
        total: parts.length,
        ready: parts.filter(view => view.status === 'ready').length,
        reused: parts.filter(view => view.status === 'reused').length,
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

/**
 * Los meses que Sol (el agente de imágenes) tiene dados de alta. Copia de `periods` en ConsultantImageAgent::LANES: una
 * pieza con foto de otro mes truena («La edición del agente no corresponde a esta pieza») y, con `si_falla: esperar`, no
 * sale. Al dar de alta un mes allá, agregarlo aquí.
 */
export const SOL_PERIODS = ['2026-12']
export const SOL_LANES = new Set(['circulo_rosa', 'bienvenida', 'iniciadora', 'perlas', 'ordenantes'])

/**
 * Quién la hace cuando no es sólo el motor, en una línea y en llano (comprobado en el código el 16-dic-2026):
 *  - Sol (ConsultantImageAgent::LANES): la variante de la plantilla lleva su marca, su acomodo y su base. Con foto la
 *    pieza la arma Sol; sin foto sale con el llenado de esa misma plantilla, y el video es el de la plantilla con la
 *    persona de Sol. La plantilla SÍ hace falta.
 *  - Ordenantes: la variante sólo trae el `engine`; la arma Sol también sin foto. La plantilla hace falta (lleva la marca).
 *  - Cuadro de Honor del Área (AreaHonorImages): el agente arma la pieza sobre la plantilla del Plan Área.
 *  - El cierre de Círculo Rosa: lo hace completo el agente de piezas (ProductionStatusService::AGENT_CLOSING; Entregas
 *    lo cuenta «sin plantillas»). La plantilla no se usa.
 */
export const AGENT_TEXT: Record<string, string> = {
    ordenantes: 'La arma Sol con el arte de Astra; la plantilla lleva su marca',
    circulo_rosa: 'Con foto la arma Sol; sin foto sale con esta plantilla, y el video también',
    bienvenida: 'Con foto la arma Sol; sin foto sale con esta plantilla, y el video también',
    iniciadora: 'Con foto la arma Sol; sin foto sale con esta plantilla, y el video también',
    perlas: 'Con foto la arma Sol; sin foto sale con esta plantilla, y el video también',
    honor_area: 'La arma el agente del Área sobre esta plantilla',
    cierre_circulo_rosa: 'La hace el agente de piezas con el arte de Astra, sin plantilla. Márcala cuando Astra lo entregue',
}

export const agentText = (agent?: string | null) => (agent ? AGENT_TEXT[agent] ?? 'La arma un agente sobre esta plantilla' : null)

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
    'newsletter:template': 'Súbela apagada y enciéndela el 1: encendida, la app la ofrece desde hoy.',
    'newsletter:dynamic': 'Va con la plantilla del boletín: queda lista al encender ésa.',
    // Las tareas salen por su fecha de publicación
    'content:library': 'Se programa ya: cada pieza sale en su fecha.',
    // Una capacitación encendida se ve de inmediato (no tiene fecha de publicación)
    'content:enterate': 'Déjala apagada y enciéndela el 1: encendida se ve desde hoy.',
    'content:magazines': 'Se carga ya: cada revista dice desde qué día vale.',
}
