import { APP_ROUTES } from '@/constants/app'
import { DownloadRun } from '@/pages/Reports/useReports'
import { dailyDone, dailyMissing, dailyReceived } from '@/utils/dailyReports'
import { clock, dayKey, isToday } from './lib'

/**
 * La torre por CAUSAS, no por corridas (David, 4-nov-2026: «es una imagen saturada que nada me dice: reintento,
 * reintento, descarga… no tengo idea qué pasó»). Ese día una sola contraseña cambiada (035197) salía como 13 renglones:
 * cada descarga, cada reintento y cada reporte con «falta 1». Aquí se juntan las fallas del robot por clienta y por
 * motivo, se dice en palabras qué pasó, qué reportes no bajaron y qué hacer; lo que se arregló solo va aparte.
 */

export type ProblemTone = 'bad' | 'warn'

export interface PulseProblem {
    id: string
    tone: ProblemTone
    tag: string
    title: string
    /** Qué pasó, en palabras */
    what: string
    /** Qué hacer (si hay algo que hacer) */
    todo?: string
    actions?: Array<{ label: string, to: string }>
}

/** Lo que falló hoy y ya no pide nada (se arregló solo, ya entra, no es un reporte): aparte, sin contar como pendiente. */
export interface PulseResolved {
    id: string
    text: string
}

/** Una persona del robot: su nombre y el id de su ficha (si ya se sabe). */
export interface RobotPerson {
    name: string
    clientId?: string
}

/** Una cuenta que hoy no tiene su reporte (lo manda la API; `rejected`: bajó pero el import lo rechazó). */
export interface MissingAccount {
    account: string
    name: string
    rejected?: boolean
    /** No ha tenido ese reporte en los últimos 3 días: casi siempre, que acaba de entrar (o volver) a un plan que lo trae */
    first_time?: boolean
    /** Con qué login entra el robot (su cuenta invitada, si la tiene): así se llama en las fallas del robot */
    login?: string
    /** Último día («YYYY-MM-DD») que le bajó ese reporte, con datos o vacío; null si nunca le ha bajado */
    last_loaded_on?: string | null
    /** Su alta en Eyplease («YYYY-MM-DD»): a la que nunca le ha bajado, desde cuándo se le pide */
    client_since?: string | null
}

interface DailyReportLike {
    section_key: string
    name: string
    usual: number
    loaded: number
    empty?: number
    last_at: string | null
    /** Quién falta hoy. Si no viene (API vieja u otro día), la torre sólo cuenta. */
    missing?: MissingAccount[] | null
}

/** Por qué le falta a cada quien su reporte del día */
export interface Explanation {
    account: string
    name: string
    label: string
}

/** `not_offered`: la API ya sabe que su portal no le ofrece ese reporte (PortalOffersService): no es pendiente */
type Failure = { account: string, reportKey?: string, error?: string, category?: string, status?: string, not_offered?: boolean }

/* El robot nombra cada archivo por su `reportKey`; la sección del robot (`run.sections`) y la del reporte diario de la
   API no siempre se llaman igual (ver `src/daily/daily-section.registry.ts` del robot). */
const ROBOT_SECTION_OF: Record<string, string> = { daily_sales: 'sales', initiators: 'initiators_live', national_monthly_personal_sales: 'national_sales_live' }
const DAILY_SECTION_OF: Record<string, string> = { daily_sales: 'early', sales: 'early', sales_midday: 'early_midday', initiators: 'initiators_live', national_monthly_personal_sales: 'national_sales_live' }

/** Nombre de cada reporte o sección del robot, como lo dice David. */
export const REPORT_NAME: Record<string, string> = {
    early: 'Tempraneras', sales: 'Tempraneras', daily_sales: 'Tempraneras',
    /* Las mismas ventas del día de Básico y Ejecutivo: otra tanda, a las 11:30 con los Corazones (desde el 11-nov-2026) */
    early_midday: 'Tempraneras · Básico y Ejecutivo', sales_midday: 'Tempraneras · Básico y Ejecutivo',
    pink_circle_hearts: 'Corazones de Círculo Rosa', pink_circle_vip_plus: 'Círculo Rosa VIP Plus',
    initiators: 'Iniciadoras al día', initiators_live: 'Iniciadoras al día',
    national_monthly_personal_sales: 'Ventas del Área al día', national_sales_live: 'Ventas del Área al día',
    area_recognition_live: 'Producción del Área al día', area_recognition: 'Reconocimiento de Área',
    consultant_orders: 'Órdenes de consultoras', consultant_orders_self: 'Órdenes propias de consultoras',
    career_levels: 'Nivel de carrera', production_goal: 'Metas del reto de producción',
    /* Del cierre (los pide el repaso de las tardías, `reports:catch-up`) */
    group_production: 'Producción de grupo', diqs: 'DIQs de la unidad', pink_circle: 'Círculo Rosa', unity_monthly_personal_sales: 'Ventas del mes',
    birthdays: 'Cumpleaños', anniversaries: 'Aniversarios', national_birthdays: 'Cumpleaños del Área', national_anniversaries: 'Aniversarios del Área',
}

const reportName = (key: string, reports: DailyReportLike[]) =>
    reports.find(report => report.section_key === (DAILY_SECTION_OF[key] ?? key))?.name ?? REPORT_NAME[key] ?? key

/** El robot entra con su login de Mary Kay («014174_david»); la clienta es la cuenta de antes del guion bajo. */
export const baseAccount = (login: string) => login.split('_')[0]

type Cause = 'password' | 'portal' | 'view' | 'tab' | 'missing' | 'other'

const causeOf = (failure: Failure): Cause => {
    const text = `${failure.category ?? ''} ${failure.error ?? ''}`
    if (/credenciales|contraseñ/i.test(text)) return 'password'
    if (/vista_equivocada/i.test(text)) return 'view'
    /* El robot ya dice cuando el reporte cargó y su InTouch no tiene la pestaña que se pide («Unidad») */
    if (/sin_pestana|no hay pestaña/i.test(text)) return 'tab'
    if (/reporte_no_encontrado/i.test(text)) return 'missing'
    if (/timeout|waitFor|ETIMEDOUT|net::|navigation|Target closed/i.test(text)) return 'portal'
    return 'other'
}

const firstLine = (text?: string | null) => (text ?? '').split('\n')[0].trim().slice(0, 160)

/** «las 11:30», «ayer a las 23:00» o «el 3 nov a las 23:00» */
const whenText = (iso: string) => {
    const date = new Date(iso)
    if (isToday(iso)) return `las ${clock(iso)}`
    const yesterday = new Date(); yesterday.setDate(yesterday.getDate() - 1)
    if (dayKey(date) === dayKey(yesterday)) return `ayer a las ${clock(iso)}`
    return `el ${date.toLocaleDateString('es-MX', { day: 'numeric', month: 'short' })} a las ${clock(iso)}`
}

/** «ayer» o «el 3 nov», de un día «YYYY-MM-DD» */
const dayText = (day: string) => {
    const yesterday = new Date(); yesterday.setDate(yesterday.getDate() - 1)
    if (day === dayKey(yesterday)) return 'ayer'
    const [y, m, d] = day.split('-').map(Number)
    return `el ${new Date(y, m - 1, d).toLocaleDateString('es-MX', { day: 'numeric', month: 'short' })}`
}

/** «Ana, Bety y Carmen» o, si son muchas, «Ana, Bety, Carmen y 99 más» (el 9-nov salían las 102 de Corazones). */
export const fewNames = (names: string[], max = 3) =>
    names.length <= max ? listText(names) : `${names.slice(0, max).join(', ')} y ${names.length - max} más`

/** «Ana, Bety y 99 más (sin motivo registrado) · Patricia (contraseña)»: los nombres juntos por motivo, no uno por uno */
export const namesByLabel = (entries: Array<{ name: string, label: string }>) => {
    const groups = new Map<string, string[]>()
    entries.forEach(entry => groups.set(entry.label, [...(groups.get(entry.label) ?? []), entry.name]))
    return [...groups.entries()].map(([label, names]) => `${fewNames(names)} (${label})`).join(' · ')
}

/**
 * ¿Ya pasó la hora de carga (import) de ese reporte? Antes de ella, faltar es lo normal: el 9-nov a las 10:33 una cuenta
 * suelta de Corazones cargó a las 9:19 y la torre puso a las otras 102 como faltantes; la descarga es a las 11:30 y el
 * import a las 13:30. Se dan 15 minutos de margen. Sin hora conocida, cuenta como pasada.
 */
export const afterImport = (importAt: Record<string, string> | undefined, section: string, now = new Date()) => {
    const at = importAt?.[section]
    if (!at) return true
    const [h, m] = at.split(':').map(Number)
    return now.getHours() * 60 + now.getMinutes() >= h * 60 + m + 15
}

/** Días entre dos días «YYYY-MM-DD» */
const daysBetween = (from: string, to: string) => {
    const [a, b] = [from, to].map(day => { const [y, m, d] = day.split('-').map(Number); return Date.UTC(y, m - 1, d) })
    return Math.round((b - a) / 86_400_000)
}

/** ¿Esa entrada de «quién falta» es de esa cuenta del robot? El robot entra con su cuenta invitada si la tiene. */
const isAccount = (item: MissingAccount, account: string) =>
    baseAccount(item.account) === account || (!!item.login && baseAccount(item.login) === account)

/* Un tropiezo de un día lo baja la siguiente corrida; lo que lleva días sin bajar, no. Bpx183 falló todos los días del 3
   al 10-dic-2026 sin bajar un solo reporte y la torre decía «suele ser lentitud del portal, la siguiente corrida lo baja
   sola»: sólo veía las corridas de hoy. Desde 2 días sin bajar (ni ayer ni hoy) se dice que no es lentitud. */
const STUCK_DAYS = 2

/* A la que nunca le ha bajado se le cuenta desde su alta, pero sólo si es reciente: una clienta vieja que nunca lo tuvo
   casi siempre acaba de subir a un plan que lo trae, y no sabemos desde cuándo (no hay fecha del cambio de plan). */
const NEVER_MAX_DAYS = 31

/* Candado: «atorada» sólo si ese reporte SÍ les bajó hoy a la mayoría de las demás. Si el portal se cae para todas dos
   días seguidos (el 15-nov-2026 estuvo caído un día entero) no es su cuenta, y saldría una tarjeta falsa por cada una. */
const OTHERS_SHARE = 0.5

type Stuck = { days: number, since: string, never: boolean }

/** En qué paso se atora, en palabras, de lo que dijo el robot */
const stuckStep = (error?: string) => {
    const tab = /no hay pestaña "([^"]+)"(?:; pestañas visibles: (.*))?/i.exec(error ?? '')
    if (tab) return `el robot entra a su InTouch y abre el reporte, pero ahí no existe la pestaña «${tab[1]}»${tab[2] ? ` (las que hay: ${tab[2]})` : ''}`
    if (/locator\.click/i.test(error ?? '')) return 'el robot entra a su InTouch y abre el reporte, pero no logra elegir la pestaña de la vista (normalmente «Unidad»)'
    if (/vista_equivocada|otra vista/i.test(error ?? '')) return 'el robot entra a su InTouch, pero el portal le da otra vista del reporte'
    if (/reporte_no_encontrado|no se encontro el reporte/i.test(error ?? '')) return 'el robot entra a su InTouch, pero el reporte no trae nada que exportar'
    if (/waitFor|timeout/i.test(error ?? '')) return 'el robot entra a su InTouch, pero la página del reporte no termina de cargar'
    return `el robot dice «${firstLine(error) || 'sin detalle'}»`
}

const listText = (items: string[]) => items.length <= 1 ? items.join('') : `${items.slice(0, -1).join(', ')} y ${items[items.length - 1]}`
const times = (n: number) => n === 1 ? '1 vez' : `${n} veces`

const runTime = (run: DownloadRun) => run.finished_at ?? run.queued_at ?? ''
const runDone = (run: DownloadRun) => run.status !== 'queued' && run.status !== 'running'
/** La API da las corridas de la más nueva a la más vieja: «la que sí salió» es la PRIMERA después de la falla. */
const earliest = (runs: DownloadRun[]) => [...runs].sort((a, b) => runTime(a).localeCompare(runTime(b)))[0] ?? null

/* «Sin datos»: el robot entró y el portal no trae registros (el 5-nov, «Cumpleaños del Área» de noviembre aún vacío). No
   es falla: no hay nada que bajar. El robot lo manda en `failures` con status `skipped`. */
const isNoData = (failure: Failure) => failure.status === 'skipped' || failure.category === 'sin_datos' || /sin registros|sin datos/i.test(failure.error ?? '')

/* El robot nombra el archivo de ventas `daily_sales` en sus dos tandas; la de las 11:30 (Básico y Ejecutivo) es su propia
   sección del robot (`sales_midday`) y su propia fila en la torre (`early_midday`). Una falla de ventas en una corrida de
   esa tanda se cuenta en la suya: si no, se buscaba en «Tempraneras», donde ellas no están, y se perdía. */
const laneKey = (run: DownloadRun, failure: Failure): Failure => {
    const sections = run.sections ?? []
    return failure.reportKey === 'daily_sales' && sections.includes('sales_midday') && !sections.includes('sales')
        ? { ...failure, reportKey: 'sales_midday' }
        : failure
}

/** La fila de la torre de una sección o un reporte del robot («sales_midday» → «early_midday», «daily_sales» → «early»). */
export const dailySectionOf = (key: string) => DAILY_SECTION_OF[key] ?? key

/** La sección del robot (`run.sections`) de un reporte que falló en esa corrida («daily_sales» → «sales» o «sales_midday»). */
export const robotSectionOf = (run: DownloadRun, reportKey: string) => {
    const key = laneKey(run, { account: '', reportKey }).reportKey ?? reportKey
    return ROBOT_SECTION_OF[key] ?? key
}

const failuresOf = (run: DownloadRun): Failure[] => {
    const listed = ((run.result?.failures ?? []) as Failure[]).filter(failure => !isNoData(failure) && !failure.not_offered).map(failure => laneKey(run, failure))
    if (listed.length) return listed
    /* Traía detalle y todo era «sin datos» o «su portal no lo ofrece»: no hay nada que adivinar */
    if (run.result?.failures?.length) return []
    /* Corridas viejas sin detalle: si fallaron todas las que pidió, se sabe quiénes */
    if (run.clients?.length && (run.result?.failed ?? 0) >= run.clients.length) {
        return run.clients.flatMap(account => (run.sections ?? []).map(section => ({ account, reportKey: section })))
    }
    return []
}

/** ¿Una corrida POSTERIOR y terminada pidió ese reporte de esa cuenta y no lo volvió a fallar? */
const fetchedAfter = (failure: Failure, run: DownloadRun, runs: DownloadRun[]) => {
    const since = new Date(runTime(run)).getTime()
    const key = failure.reportKey ?? ''
    const section = ROBOT_SECTION_OF[key] ?? key
    const account = baseAccount(failure.account)
    return earliest(runs.filter(other => {
        if (other.run_id === run.run_id || other.status !== 'completed' || !other.finished_at) return false
        if (new Date(other.finished_at).getTime() <= since) return false
        const sections = other.sections ?? []
        if (key ? !sections.includes(section) && !sections.includes(key) : !(run.sections ?? []).every(item => sections.includes(item))) return false
        if (other.clients?.length && !other.clients.some(login => baseAccount(login) === account)) return false
        return !failuresOf(other).some(item => baseAccount(item.account) === account && (!key || !item.reportKey || item.reportKey === key))
    }))
}

interface Input {
    /** Todas las corridas que da la API (las de hoy y alguna de ayer, para saber desde cuándo) */
    runs: DownloadRun[]
    reports: DailyReportLike[]
    people: Record<string, RobotPerson>
    /** Desde qué día («YYYY-MM-DD») se ve faltar a una cuenta que nunca ha tenido ese reporte (`cuenta|sección`) */
    firstSeen?: Record<string, string>
    /** Hora de carga de cada reporte del día («HH:MM», del calendario de la torre) */
    importAt?: Record<string, string>
}

export interface Diagnosis {
    problems: PulseProblem[]
    resolved: PulseResolved[]
    /** Por sección del reporte diario: quién falta y por qué (para que la tarjeta del reporte lo diga) */
    explained: Record<string, Explanation[]>
    /** Cuentas con fallas de hoy: a éstas se les busca el nombre */
    accounts: string[]
    /** Cuentas nuevas en un reporte vistas HOY por primera vez (`cuenta|sección`): se guardan para saber mañana */
    newlySeen: string[]
}

/** Lee las corridas del robot de hoy y dice qué pasó, por clienta y por motivo. */
export const diagnoseRobot = ({ runs, reports, people, firstSeen = {}, importAt }: Input): Diagnosis => {
    const today = runs.filter(run => isToday(run.queued_at ?? run.finished_at))
    const done = today.filter(runDone)
    const reportOf = new Map(reports.map(report => [report.section_key, report]))
    /* El nombre: de su ficha o, si no, de la lista de quién falta que manda la API */
    const missingName = new Map(reports.flatMap(report => report.missing ?? [])
        .flatMap(item => [item.account, item.login].filter((login): login is string => !!login).map(login => [baseAccount(login), item.name] as const)))
    const personName = (account: string) => people[account]?.name ?? missingName.get(account)
    const nameOf = (account: string) => personName(account) ?? `la cuenta ${account}`
    const who = (account: string) => personName(account) ? `${personName(account)} (${account})` : `La cuenta ${account}`

    const problems: PulseProblem[] = []
    const resolved: PulseResolved[] = []
    const explained: Record<string, Explanation[]> = {}
    const accounts = new Set<string>()
    const newlySeen = new Set<string>()
    const today0 = dayKey(new Date())

    /* 1. Corridas que se cayeron enteras (sin resultado). Si después salió otra de lo mismo, ya no es pendiente. */
    done.filter(run => run.status === 'failed' || run.status === 'rejected').forEach(run => {
        const names = listText((run.sections ?? []).map(key => reportName(key, reports))) || 'reportes'
        const later = earliest(done.filter(other => other.status === 'completed' && new Date(runTime(other)) > new Date(runTime(run))
            && (run.sections ?? []).every(key => (other.sections ?? []).includes(key))))
        if (later) {
            resolved.push({ id: `run-${run.run_id}`, text: `La descarga de ${names} de ${whenText(run.queued_at ?? runTime(run))} se cayó; la de ${whenText(runTime(later))} sí terminó.` })
            return
        }
        problems.push({
            id: `run-${run.run_id}`,
            tone: 'bad',
            tag: 'Robot',
            title: `La descarga de ${names} se cayó`,
            what: `Empezó a ${whenText(run.queued_at ?? runTime(run))} y no terminó${run.error ? `: «${firstLine(run.error)}»` : '.'}`,
            todo: 'Vuelve a lanzarla desde Reportes.',
            actions: [{ label: 'Ver corridas', to: APP_ROUTES.REPORTS.DASHBOARD }],
        })
    })

    /* 1b. Reportes que el portal trae vacíos: se dice, sin contarlo como pendiente */
    done.filter(run => run.status === 'completed').forEach(run => {
        ((run.result?.failures ?? []) as Failure[]).filter(isNoData).map(failure => laneKey(run, failure)).forEach(failure => {
            const account = baseAccount(failure.account)
            const key = failure.reportKey ?? (run.sections ?? [])[0] ?? ''
            const id = `empty-${account}-${key}`
            accounts.add(account)
            if (!resolved.some(item => item.id === id)) {
                resolved.push({ id, text: `${nameOf(account)}: ${reportName(key, reports)} todavía no trae registros en su portal («${firstLine(failure.error) || 'sin datos'}»); no hay nada que bajar.` })
            }
        })
    })

    /* 1c. Reportes que su portal no le ofrece (una DIQ no tiene Corazones ni Producción de grupo, 12-dic-2026): la API lo
       decide por lo que el robot vio varios días y se recoge solo el día que el portal se lo dé. Se dice, sin tarjeta. */
    done.filter(run => run.status === 'completed').forEach(run => {
        ((run.result?.failures ?? []) as Failure[]).filter(failure => failure.not_offered && !isNoData(failure)).map(failure => laneKey(run, failure)).forEach(failure => {
            const account = baseAccount(failure.account)
            const key = failure.reportKey ?? (run.sections ?? [])[0] ?? ''
            const id = `offer-${account}-${key}`
            accounts.add(account)
            if (!resolved.some(item => item.id === id)) {
                resolved.push({ id, text: `${nameOf(account)}: su portal de Mary Kay no le ofrece ${reportName(key, reports)}; no cuenta como pendiente. El robot lo sigue intentando por si se lo da.` })
            }
        })
    })

    /* 2. Cuentas que no bajaron: se juntan por clienta y motivo. Lo que una corrida posterior bajó, o lo que ya está
       completo en su reporte del día, se arregló solo. */
    type Open = { account: string, cause: Cause, keys: Set<string>, attempts: number, runs: Set<string>, first: string, last: string, error?: string }
    const open = new Map<string, Open>()
    done.filter(run => run.status === 'completed').forEach(run => {
        failuresOf(run).forEach(failure => {
            const account = baseAccount(failure.account)
            const key = failure.reportKey ?? (run.sections ?? [])[0] ?? ''
            accounts.add(account)
            const later = fetchedAfter(failure, run, done)
            const report = reportOf.get(DAILY_SECTION_OF[key] ?? key)
            /* Si la API dice quién falta hoy en ese reporte y ella no está, ya lo tiene o ya no se le pide (el 4-nov, Rocío
               con «Producción del Área», que sólo tienen las Nacionales): no es aviso. */
            if (!later && report?.missing && !report.missing.some(item => isAccount(item, account))) return
            if (later || (report && dailyDone(report))) {
                const id = `ok-${account}-${key}`
                if (!resolved.some(item => item.id === id)) {
                    resolved.push({ id, text: `${nameOf(account)}: ${reportName(key, reports)} no bajó a ${whenText(runTime(run))}${later ? `; a ${whenText(runTime(later))} ya bajó` : '; el reporte ya está completo'}.` })
                }
                return
            }
            const cause = causeOf(failure)
            /* El nivel de carrera no es un reporte: si el portal no lo dice (a algunas Nacionales sólo les llega el código)
               o tarda, se queda el que ya tenía. Se cuenta, pero no es pendiente. La contraseña sí se queda abajo. */
            if (key === 'career_levels' && cause !== 'password') {
                const id = `lvl-${account}`
                if (!resolved.some(item => item.id === id)) {
                    resolved.push({ id, text: `${nameOf(account)}: no se pudo leer su nivel de carrera («${firstLine(failure.error) || 'sin detalle'}»); se queda con el que ya tenía.` })
                }
                return
            }
            const id = `${account}|${cause}`
            const item = open.get(id) ?? { account, cause, keys: new Set<string>(), attempts: 0, runs: new Set<string>(), first: runTime(run), last: runTime(run), error: failure.error }
            item.keys.add(key)
            /* Intentos = corridas distintas: Corazones y VIP Plus fallados en la misma corrida son UN intento */
            item.runs.add(run.run_id)
            item.attempts = item.runs.size
            if (runTime(run) < item.first) item.first = runTime(run)
            if (runTime(run) > item.last) item.last = runTime(run)
            open.set(id, item)
        })
    })

    /* «Desde cuándo»: la falla más vieja del mismo motivo en las corridas que hay (incluye las de ayer) */
    const sinceOf = (account: string, cause: Cause, fallback: string) => runs
        .filter(run => runDone(run))
        .filter(run => failuresOf(run).some(failure => baseAccount(failure.account) === account && causeOf(failure) === cause))
        .map(runTime).filter(Boolean).sort()[0] ?? fallback

    /* ¿Una corrida POSTERIOR a la falla volvió a entrar a su InTouch? La pidió y no falló por contraseña (si falló por
       otra cosa, igual ya pasó del login). El 4-nov David capturó la contraseña nueva de 035197 a las 19:25 y la torre
       siguió diciendo «ya no funciona» hasta el día siguiente. */
    const loggedInAfter = (account: string, keys: Set<string>, since: string) => earliest(done.filter(run => {
        if (run.status !== 'completed' || runTime(run) <= since) return false
        const own = failuresOf(run).filter(failure => baseAccount(failure.account) === account)
        if (own.some(failure => causeOf(failure) === 'password')) return false
        if (run.clients?.length) return run.clients.some(login => baseAccount(login) === account)
        /* Sin lista de cuentas fue a todas las que tienen ese reporte: cuenta si es de lo que a ella le faltaba */
        return own.length > 0 || [...keys].some(key => (run.sections ?? []).includes(ROBOT_SECTION_OF[key] ?? key))
    }))

    const CAUSE_SHORT: Record<Cause, string> = { password: 'contraseña', portal: 'el portal no respondió', view: 'vista equivocada', tab: 'su InTouch no tiene esa pestaña', missing: 'su portal no lo tiene', other: 'error del robot' }

    /* Desde cuándo no le baja NINGUNO de esos reportes, de la lista de quién falta que manda la API (último día que le
       bajó o, si nunca, su alta). Null si alguno bajó hace poco, si no se sabe (API vieja, otro día) o si hoy tampoco les
       bajó a la mayoría de las demás (ver OTHERS_SHARE). */
    const stuckOf = (account: string, keys: Set<string>): Stuck | null => {
        let best: Stuck | null = null
        for (const key of keys) {
            const report = reportOf.get(DAILY_SECTION_OF[key] ?? key)
            const others = Math.max((report?.usual ?? 0) - 1, 1)
            if (!report || !isToday(report.last_at) || dailyReceived(report) < others * OTHERS_SHARE) return null
            const entry = report.missing?.find(item => isAccount(item, account))
            const since = entry?.last_loaded_on ?? entry?.client_since
            if (!entry || !since) return null
            const stuck = { days: daysBetween(since, today0), since, never: !entry.last_loaded_on }
            if (stuck.never && stuck.days > NEVER_MAX_DAYS) return null
            if (!best || stuck.days < best.days) best = stuck
        }
        return best && best.days >= STUCK_DAYS ? best : null
    }

    /* El portal tardó UNA vez con un reporte del día: todos tienen reintento automático (12:30, 12:50…) y casi siempre las
       baja. Se dice en una línea; si el reintento vuelve a fallar, ya son 2 intentos y sale arriba con su nombre. El 5-nov
       a las 11:56 el portal tardó con 9 cuentas y eran 9 tarjetas antes del reintento. */
    const waiting: Open[] = []

    open.forEach(item => {
        const names = [...item.keys].map(key => reportName(key, reports))
        const uniqueNames = [...new Set(names)]
        const loginBack = item.cause === 'password' ? loggedInAfter(item.account, item.keys, item.last) : null
        const stuck = item.cause !== 'password' ? stuckOf(item.account, item.keys) : null
        const waitsRetry = !stuck && item.cause === 'portal' && item.attempts === 1 && [...item.keys].every(key => reportOf.has(DAILY_SECTION_OF[key] ?? key))
        ;[...item.keys].forEach(key => {
            const section = DAILY_SECTION_OF[key] ?? key
            const label = loginBack ? 'contraseña ya corregida, baja en la siguiente corrida' : stuck ? `lleva ${stuck.days} días sin bajar` : waitsRetry ? 'el portal no respondió; entra al reintento' : CAUSE_SHORT[item.cause]
            if (!(explained[section] ?? []).some(entry => entry.account === item.account)) {
                explained[section] = [...(explained[section] ?? []), { account: item.account, name: nameOf(item.account), label }]
            }
        })

        if (waitsRetry) {
            waiting.push(item)
            return
        }

        if (loginBack) {
            resolved.push({
                id: `pw-${item.account}`,
                text: `${nameOf(item.account)}: su contraseña ya funciona; a ${whenText(runTime(loginBack))} el robot volvió a entrar a su InTouch. Lo que hoy no bajó (${listText(uniqueNames)}) se baja en la siguiente corrida.`,
            })
            return
        }

        /* Desde el hackeo de Mary Kay (InTouch caído del 15 al 18-nov-2026) la contraseña es OPCIONAL y no se le pide a nadie
           (David, 19-nov): una que ya no funciona se dice, pero no es pendiente. Si la clienta manda la nueva, se captura
           en su ficha y en la siguiente corrida `loginBack` la da por arreglada. */
        if (item.cause === 'password') {
            /* Las corridas que da la API son las últimas 20 (un día): el «desde» sale mejor del último día que le bajó */
            const down = stuckOf(item.account, item.keys)
            resolved.push({
                id: `pw-${item.account}`,
                text: down && !down.never
                    ? `${nameOf(item.account)}: su contraseña de Mary Kay ya no funciona; lo último que le bajó fue ${dayText(down.since)} (${down.days} días) y hoy no bajaron ${listText(uniqueNames)}. No se le pide (es opcional); si la manda, va en su ficha.`
                    : `${nameOf(item.account)}: su contraseña de Mary Kay ya no funciona desde ${whenText(sinceOf(item.account, 'password', item.first))} y hoy no bajaron ${listText(uniqueNames)}. No se le pide (es opcional); si la manda, va en su ficha.`,
            })
            return
        }
        /* Lleva días sin bajar, o su InTouch no tiene la pestaña: no es lentitud y no se arregla sola */
        if (stuck || item.cause === 'tab') {
            const clientId = people[item.account]?.clientId
            const since = !stuck ? '' : stuck.never
                ? `Nunca le ha bajado desde su alta (${dayText(stuck.since).replace(/^el /, '')}): lleva ${stuck.days} días así. `
                : `Lo último que le bajó fue ${dayText(stuck.since)}: lleva ${stuck.days} días sin bajar. `
            problems.push({
                id: `stuck-${item.account}`,
                tone: 'warn',
                tag: 'Portal de Mary Kay',
                title: stuck
                    ? `${who(item.account)}: lleva ${stuck.days} días sin bajar ${listText(uniqueNames)}`
                    : `${who(item.account)}: su InTouch no tiene la pestaña que pide ${listText(uniqueNames)}`,
                what: `${since}Hoy lo intentó ${times(item.attempts)} (la última a ${whenText(item.last)}): ${stuckStep(item.error)}.`,
                todo: 'No es lentitud del portal y no se va a arreglar sola. Revisa en su ficha su plan y su cuenta de Mary Kay: si no es Directora con unidad (o el login guardado no ve su unidad), ese reporte no le corresponde y hay que quitárselo del plan; si sí lo es, pídele que confirme que en su InTouch ve la pestaña «Unidad».',
                actions: [
                    ...(clientId ? [{ label: 'Abrir su ficha', to: APP_ROUTES.CLIENTS.DETAIL.replace(':id', clientId) }] : []),
                    { label: 'Ver corridas', to: APP_ROUTES.REPORTS.DASHBOARD },
                ],
            })
            return
        }
        if (item.cause === 'portal' || item.cause === 'view') {
            /* Si ya venía fallando de antes de hoy, se dice: es la pista de que su portal no tiene ese reporte */
            const since = sinceOf(item.account, item.cause, item.first)
            const before = !isToday(since) ? ` También falló ${whenText(since)}.` : ''
            problems.push({
                id: `portal-${item.account}`,
                tone: 'warn',
                tag: 'Portal de Mary Kay',
                title: item.cause === 'view'
                    ? `${who(item.account)}: el portal le dio otra vista de ${listText(uniqueNames)}`
                    : `${who(item.account)}: el portal de Mary Kay no cargó ${listText(uniqueNames)}`,
                what: (item.cause === 'view'
                    ? `Se pidió la vista de la pestaña correcta y el portal insistió en otra (${times(item.attempts)} hoy, la última a ${whenText(item.last)}).`
                    : `Lo intentó ${times(item.attempts)} hoy (la última a ${whenText(item.last)}) y la página no respondió a tiempo.`) + before,
                todo: 'Suele ser lentitud del portal y la siguiente corrida lo baja sola. Si mañana sigue igual, puede que su InTouch no tenga ese reporte.',
                actions: [{ label: 'Ver corridas', to: APP_ROUTES.REPORTS.DASHBOARD }],
            })
            return
        }
        problems.push({
            id: `other-${item.account}-${item.cause}`,
            tone: 'warn',
            tag: 'Robot',
            title: item.cause === 'missing'
                ? `${who(item.account)}: su portal no tiene ${listText(uniqueNames)}`
                : `${who(item.account)}: no bajó ${listText(uniqueNames)}`,
            what: item.cause === 'missing'
                ? `El robot entró a su InTouch y el portal no lo trae (${times(item.attempts)}): «${firstLine(item.error) || 'no aparece'}».`
                : `El robot lo intentó ${times(item.attempts)} y dijo: «${firstLine(item.error) || 'sin detalle'}».`,
            todo: item.cause === 'missing'
                ? 'Su cuenta entra bien: es el portal el que no trae ese dato. Si no le corresponde, se le deja de pedir.'
                : 'Revisa la corrida en Reportes.',
            actions: [{ label: 'Ver corridas', to: APP_ROUTES.REPORTS.DASHBOARD }],
        })
    })

    if (waiting.length) {
        const reportsOf = [...new Set(waiting.flatMap(item => [...item.keys].map(key => reportName(key, reports))))]
        const last = waiting.map(item => item.last).sort().slice(-1)[0]
        resolved.push({
            id: 'portal-waiting',
            text: `El portal de Mary Kay no respondió a ${whenText(last)} con ${waiting.length === 1 ? nameOf(waiting[0].account) : `${waiting.length} cuentas`}${waiting.length > 1 && waiting.length <= 3 ? ` (${listText(waiting.map(item => nameOf(item.account)))})` : ''} en ${listText(reportsOf)}: entran al reintento automático; si vuelven a fallar, salen aquí arriba.`,
        })
    }

    /* 3. Reportes del día con faltantes que ninguna falla del robot explica (p. ej. el import no corrió) */
    const running = today.filter(run => !runDone(run)).flatMap(run => run.sections ?? []).map(key => DAILY_SECTION_OF[key] ?? key)
    reports.filter(report => isToday(report.last_at) && !dailyDone(report) && !running.includes(report.section_key) && afterImport(importAt, report.section_key)).forEach(report => {
        const known = explained[report.section_key] ?? []
        /* Con la lista de la API se dice quién: las que faltan y ninguna falla del robot explica */
        if (report.missing) {
            const pendingMissing = report.missing.filter(item => !known.some(entry => isAccount(item, entry.account)))
            /* Su primer día con ese reporte (nunca lo ha tenido y hoy es el primer día que se le ve faltar): entró a un plan
               que lo trae después de la descarga. Se dice, pero no es pendiente; si mañana sigue igual, sí avisa. */
            const firstDay = pendingMissing.filter(item => item.first_time && (firstSeen[`${baseAccount(item.account)}|${report.section_key}`] ?? today0) >= today0)
            firstDay.forEach(item => {
                const account = baseAccount(item.account)
                newlySeen.add(`${account}|${report.section_key}`)
                explained[report.section_key] = [...(explained[report.section_key] ?? []), { account, name: item.name, label: 'primer día con este reporte' }]
                resolved.push({ id: `first-${account}-${report.section_key}`, text: `${item.name}: es su primer día con ${report.name} (seguramente acaba de entrar —o volver— a un plan que lo trae); el robot lo baja desde la siguiente descarga.` })
            })
            const unknown = pendingMissing.filter(item => !firstDay.includes(item))
            if (!unknown.length) return
            const stale = unknown.filter(item => item.first_time)
            const rejected = unknown.filter(item => item.rejected)
            unknown.forEach(item => {
                explained[report.section_key] = [...(explained[report.section_key] ?? []), { account: baseAccount(item.account), name: item.name, label: item.rejected ? 'el import rechazó su archivo' : item.first_time ? 'hace días que no se le baja' : 'sin motivo registrado' }]
            })
            problems.push({
                id: `report-${report.section_key}`,
                tone: 'warn',
                tag: 'Reportes',
                title: `${report.name}: ${unknown.length === 1 ? `le falta a ${unknown[0].name}` : `faltan ${unknown.length} cuentas`}`,
                what: rejected.length === unknown.length
                    ? `Su archivo sí bajó, pero el import lo rechazó (${fewNames(unknown.map(item => item.name))}).`
                    : stale.length === unknown.length
                        ? `Hace días que no se le baja este reporte y ya no es su primer día (se le ve faltar desde ${dayText(firstSeen[`${baseAccount(stale[0].account)}|${report.section_key}`] ?? today0)}): el robot no la está incluyendo.`
                        : `El robot no reportó ninguna falla de ${unknown.length === 1 ? 'ella' : `ellas (${fewNames(unknown.map(item => item.name))})`} hoy: puede que no se le haya pedido o que el archivo no se haya cargado.`,
                todo: stale.length === unknown.length ? 'Revisa que su plan traiga este reporte y que su contraseña de InTouch esté capturada.' : 'Ábrelo en Reportes para ver qué pasó.',
                actions: [{ label: 'Ver las que faltan', to: APP_ROUTES.REPORTS.DASHBOARD }],
            })
            return
        }
        const missing = dailyMissing(report)
        if (missing <= known.length) return
        const rest = missing - known.length
        problems.push({
            id: `report-${report.section_key}`,
            tone: 'warn',
            tag: 'Reportes',
            title: `${report.name}: ${rest === 1 ? 'falta 1 cuenta' : `faltan ${rest} cuentas`} sin motivo registrado`,
            what: `Hay ${report.loaded + (report.empty ?? 0)} de ${report.usual} y el robot no reportó ninguna falla de ${rest === 1 ? 'esa cuenta' : 'esas cuentas'}: puede que no se le haya pedido o que el archivo no se haya cargado.`,
            todo: 'Ábrelo en Reportes para ver cuáles faltan.',
            actions: [{ label: 'Ver las que faltan', to: APP_ROUTES.REPORTS.DASHBOARD }],
        })
    })

    const order: Record<ProblemTone, number> = { bad: 0, warn: 1 }
    return {
        problems: problems.sort((a, b) => order[a.tone] - order[b.tone]),
        resolved,
        explained,
        accounts: [...accounts],
        newlySeen: [...newlySeen].filter(key => !firstSeen[key]),
    }
}
