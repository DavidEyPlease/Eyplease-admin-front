import { useEffect, useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'

import { API_ROUTES } from '@/constants/api'
import { APP_ROUTES } from '@/constants/app'
import { companyHas, isDefaultCompany } from '@/constants/companies'
import { DEFAULT_COUNTRY } from '@/constants/countries'
import useFetchQuery from '@/hooks/useFetchQuery'
import { LiveNews } from '@/interfaces/liveNews'
import { IClient } from '@/interfaces/clients'
import { ApiResponse } from '@/interfaces/common'
import { DeliveryAlert, DeliveryAlertsResponse } from '@/interfaces/deliveries'
import { AdminOverview, OverviewWaTicket, ServiceRequest } from '@/interfaces/overview'
import { IPostRenderRun } from '@/interfaces/posts'
import { AdminPulse, LaneNote, PortalRun, PulseLane, PulsePieces } from '@/interfaces/pulse'
import { DownloadRun } from '@/pages/Reports/useReports'
import HttpService from '@/services/http'
import useCompanyStore from '@/store/company'
import useCountryStore from '@/store/country'
import { clock, dayKey, isToday, lanesFromDaily } from './lib'
import { afterImport, baseAccount, dailySectionOf, diagnoseRobot, MissingAccount, namesByLabel, PulseProblem, REPORT_NAME, RobotPerson, robotSectionOf } from './problems'

import { dailyDone, dailyHeadline, dailyMissing } from '@/utils/dailyReports'

const REFRESH_MS = 2 * 60_000

/* Desde qué día se ve faltar a una cuenta en un reporte que nunca ha tenido (`cuenta|sección` → «YYYY-MM-DD»). Es del
   navegador de quien mira: el primer día se toma como «acaba de entrar a su plan» y desde el siguiente ya es aviso. */
/* Qué reportes del día carga cada import del calendario (`/pulse` trae la hora; las secciones van aquí) y la hora de
   respaldo si el calendario no llega. Ver `routes/console.php` de la API. */
const IMPORT_LANES: Record<string, { sections: string[], fallback: string }> = {
    import_early: { sections: ['early'], fallback: '08:00' },
    /* Con las ventas del día de Básico y Ejecutivo (`early_midday`), que bajan a las 11:30 y entran con este import */
    import_hearts: { sections: ['pink_circle_hearts', 'pink_circle_vip_plus', 'initiators_live', 'production_goal', 'early_midday'], fallback: '13:30' },
    import_national_live: { sections: ['national_sales_live', 'area_recognition_live'], fallback: '13:40' },
}

const FIRST_SEEN_KEY = 'eyplease-admin:torre-primer-dia'
const readFirstSeen = (): Record<string, string> => {
    try {
        return JSON.parse(localStorage.getItem(FIRST_SEEN_KEY) ?? '{}') ?? {}
    } catch {
        return {}
    }
}
const saveFirstSeen = (keys: string[]) => {
    try {
        const limit = new Date(); limit.setDate(limit.getDate() - 30)
        const kept = Object.fromEntries(Object.entries(readFirstSeen()).filter(([, day]) => day >= dayKey(limit)))
        keys.forEach(key => { kept[key] = kept[key] ?? dayKey(new Date()) })
        localStorage.setItem(FIRST_SEEN_KEY, JSON.stringify(kept))
    } catch {
        /* Sin almacenamiento la torre sigue: sólo no recuerda el primer día */
    }
}

export interface DailyReport {
    section_key: string
    name: string
    usual: number
    loaded: number
    /** Bajaron hoy pero vinieron vacíos (en Tempraneras: la unidad aún no tiene órdenes). No faltan. */
    empty?: number
    rejected: number
    date: string
    last_at: string | null
    /** Quién falta hoy (la API lo manda sólo para el día de hoy) */
    missing?: MissingAccount[] | null
}

export type PulseTone = 'ok' | 'warn' | 'bad' | 'live' | 'plain'
export type PulseGroup = 'live' | 'publishing' | 'reports' | 'requests'

/** Un HECHO del día: algo que corrió, salió, falló o llegó. No es una métrica. */
export interface PulseEvent {
    id: string
    /** ISO para ordenar; los de días anteriores van al final */
    at: string
    time: string
    group: PulseGroup
    tag: string
    tone: PulseTone
    title: string
    text: string
    thumbs?: string[]
    actions?: Array<{ label: string, to: string }>
    /** Viene de antes de hoy y sigue sin atender */
    carried?: boolean
}

const ARTIFACT: Record<string, string> = { image: 'imagen', video: 'video', image_square: 'cuadrada' }
const ROBOT_SECTION: Record<string, string> = { ...REPORT_NAME, early: 'Ventas Mensuales Personales' }

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

/** Las cuentas (con su reporte, si se sabe) que una corrida no bajó. Sin el detalle sólo se sabe cuando fallaron todas las que pidió. */
const missedAccounts = (run: DownloadRun): Array<{ account: string, section: string | null }> | null => {
    /* Lo que su portal no le ofrece (la API lo marca `not_offered`) no es una cuenta sin bajar */
    const failures = run.result?.failures?.filter(failure => !failure.not_offered)
    if (run.result?.failures?.length) return (failures ?? []).map(failure => ({ account: failure.account, section: failure.reportKey ?? null }))
    if (run.clients?.length && (run.result?.failed ?? 0) >= run.clients.length) return run.clients.map(account => ({ account, section: null }))
    return null
}

/* Una cuenta sin bajar deja de ser aviso si OTRA corrida posterior del mismo día la pidió y la bajó. El 15-oct-2026 los
   cumpleaños de Triny (R03303) fallaron a las 9:25 por tiempo, bajaron a las 12:01 y la torre siguió con «1 por atender»
   todo el día: cumpleaños no es reporte diario y `recovered` sólo mira esos. */
const fetchedLater = (run: DownloadRun, runs: DownloadRun[]) => {
    const missed = missedAccounts(run)
    if (!missed?.length) return false
    const since = new Date(run.finished_at ?? run.queued_at ?? 0).getTime()
    return missed.every(({ account, section }) => runs.some(other => {
        if (other.run_id === run.run_id || other.status !== 'completed' || !other.finished_at) return false
        if (new Date(other.finished_at).getTime() <= since) return false
        const sections = other.sections ?? []
        if (section ? !sections.includes(robotSectionOf(run, section)) : !(run.sections ?? []).every(key => sections.includes(key))) return false
        if (other.clients?.length && !other.clients.includes(account)) return false
        if ((other.result?.failed ?? 0) === 0) return true
        const stillMissing = missedAccounts(other)
        return !!stillMissing && !stillMissing.some(item => item.account === account && (!section || !item.section || item.section === section))
    }))
}

/**
 * Un ticket del bot de WhatsApp sin resolver. Antes no salían en la torre: el 9-nov-2026 había 7 abiertos, el más viejo
 * del 21-sep, y 5 ya se habían resuelto en el chat sin marcarse. Uno de hoy es aviso; si ya lleva días, o es de prioridad
 * alta y no se atendió el mismo día, es urgente.
 */
const ticketEvent = (ticket: OverviewWaTicket): PulseEvent => {
    const today = isToday(ticket.created_at)
    return {
        id: `ticket-${ticket.id}`,
        at: ticket.created_at,
        time: today ? clock(ticket.created_at) : ticket.days <= 1 ? 'ayer' : `hace ${ticket.days} días`,
        group: 'requests',
        tag: 'Ticket de WhatsApp',
        tone: ticket.days >= 2 || (ticket.severity === 'alta' && !today) ? 'bad' : 'warn',
        title: `${ticket.client ?? 'Una clienta'} reportó un problema`,
        text: `${ticket.problem} · Cuando quede, márcalo como resuelto.`,
        actions: [
            { label: 'Abrir el chat', to: `${APP_ROUTES.WHATSAPP.INBOX}?wa=${encodeURIComponent(ticket.wa_id)}` },
            { label: 'Ver tickets', to: APP_ROUTES.WHATSAPP.TICKETS },
        ],
        carried: !today,
    }
}

/**
 * Lo de «Entregas del mes» que necesita atención: una entrega del cierre lista y sin lanzar (el Círculo Rosa de octubre
 * estuvo así seis días y la torre no lo dijo), una sin diseño, un carril en vivo que dejó de correr y las clientas que
 * siguen sin ponerse al corriente. Lo que va en tiempo no llega aquí: la API sólo manda lo atrasado.
 */
const DELIVERY_TAG: Record<DeliveryAlert['block'], string> = { closing: 'Cierre del mes', live: 'En vivo', clients: 'Clientas', month_prep: 'Próximo mes' }
const deliveryEvent = (alert: DeliveryAlert, at: string): PulseEvent => ({
    id: `delivery-${alert.id}`,
    at,
    time: clock(at),
    group: alert.block === 'live' ? 'live' : 'publishing',
    tag: DELIVERY_TAG[alert.block],
    tone: alert.tone,
    title: alert.title,
    text: alert.text,
    /* Desde el día 20 también llega lo que falta para el mes que viene: sin la pestaña «Próximo mes», lleva a Plantillas */
    actions: alert.block === 'month_prep'
        ? [{ label: 'Ver plantillas', to: APP_ROUTES.TEMPLATES.POSTS }]
        : [{ label: 'Ver en Entregas', to: `${APP_ROUTES.POSTS.DASHBOARD}?tab=entregas` }],
})

const taskEvent = (task: ServiceRequest, kind: 'request' | 'correction'): PulseEvent => {
    const today = isToday(task.created_at)
    const number = task.consecutive ? `#${task.consecutive}` : ''
    return {
        id: `${kind}-${task.id}`,
        at: task.created_at ?? new Date(0).toISOString(),
        time: today ? clock(task.created_at) : task.days === 1 ? 'ayer' : `hace ${task.days} días`,
        group: 'requests',
        tag: kind === 'correction' ? 'Corrección' : 'Solicitud',
        tone: kind === 'correction' ? 'warn' : today ? 'plain' : 'warn',
        /* Quién y qué, no sólo el número: «Mariana Núñez pidió corrección #813» */
        title: kind === 'correction' ? `${task.client ?? 'Una clienta'} pidió corrección ${number}` : `Solicitud de diseño ${number}${task.client ? ` de ${task.client}` : ''}`,
        text: [task.title, task.account].filter(Boolean).join(' · ') + (kind === 'request' ? ' · sin asignar' : ''),
        actions: [{ label: kind === 'correction' ? 'Abrir la corrección' : 'Asignar', to: APP_ROUTES.TASKS.DETAIL.replace(':id', task.id) }],
        carried: !today,
    }
}

/**
 * Todo lo que el Inicio nuevo necesita, de lo que la API YA registra: corridas de publicación,
 * corridas del robot, reportes del día, solicitudes y correcciones. De `/pulse` (nuevo) salen el
 * calendario de carriles y las piezas de hoy; si todavía no está desplegado, la página sigue en pie
 * con un calendario más corto y hechos sin miniaturas.
 */
const usePulse = () => {
    const opts = { staleTime: 60_000, refetchInterval: REFRESH_MS }
    /* Lo del negocio se pide del país y la empresa que se miran; las corridas (piezas y robot) son maquinaria
       compartida y sólo se cuentan en México y en Mary Kay, que es donde corre el robot. En otra empresa se cuentan
       SUS piezas, y sus reportes no existen (no tiene portal) */
    const country = useCountryStore(state => state.country)
    const company = useCompanyStore(state => state.company)
    const machinery = country === DEFAULT_COUNTRY && isDefaultCompany(company)
    const hasPortal = companyHas(company, 'portal')
    const byCountry = { country, company }
    const overview = useFetchQuery<AdminOverview>('/overview', { queryParams: byCountry, customQueryKey: ['admin', 'overview', country, company], ...opts })
    const reports = useFetchQuery<DailyReport[]>('/reports/daily-reports', { queryParams: byCountry, customQueryKey: ['admin', 'daily-reports', country, company], enabled: hasPortal, ...opts })
    const renderRuns = useFetchQuery<IPostRenderRun[]>(API_ROUTES.POSTS.RUNS, { customQueryKey: ['admin', 'pulse', 'render-runs'], ...opts })
    const robotRuns = useFetchQuery<DownloadRun[]>(API_ROUTES.REPORTS.DOWNLOAD_RUNS, { customQueryKey: ['admin', 'pulse', 'robot-runs'], ...opts })
    const liveNews = useFetchQuery<LiveNews>('/live-news', { queryParams: byCountry, customQueryKey: ['admin', 'live-news', country, company], enabled: hasPortal, ...opts })
    const pulse = useFetchQuery<AdminPulse>('/pulse', { queryParams: byCountry, customQueryKey: ['admin', 'pulse', 'today', country, company], ...opts })
    /* Entregas del mes: son de todos los países (como las corridas), así que sólo se cuentan en México */
    const deliveries = useFetchQuery<DeliveryAlertsResponse>(API_ROUTES.POSTS.DELIVERY_ALERTS, { customQueryKey: ['admin', 'pulse', 'deliveries'], enabled: machinery, ...opts })

    const data = overview.response
    const dailyReports = useMemo(() => hasPortal && Array.isArray(reports.response) ? reports.response : [], [hasPortal, reports.response])
    const allRobotRuns = useMemo(() => machinery && Array.isArray(robotRuns.response) ? robotRuns.response : [], [machinery, robotRuns.response])

    /* Quién es cada cuenta que falló hoy: nombre y ficha. Sólo de esas (suelen ser 0 a 3), no de todo el padrón */
    const failedAccounts = useMemo(() => diagnoseRobot({ runs: allRobotRuns, reports: dailyReports, people: {} }).accounts.sort(), [allRobotRuns, dailyReports])
    const people = useQuery<Record<string, RobotPerson>>({
        queryKey: ['admin', 'pulse', 'robot-people', failedAccounts],
        enabled: failedAccounts.length > 0,
        staleTime: 10 * 60_000,
        queryFn: async () => {
            const found: Record<string, RobotPerson> = {}
            await Promise.all(failedAccounts.map(async account => {
                try {
                    const { data: page } = await HttpService.get<ApiResponse<{ items?: IClient[] }>>(`/clients?search=${encodeURIComponent(account)}&perPage=5`)
                    const client = (page?.items ?? []).find(item => baseAccount(item.account ?? '') === account)
                    if (client) found[account] = { name: client.name, clientId: client.id }
                } catch {
                    /* Sin nombre se dice la cuenta: no rompe la torre */
                }
            }))
            return found
        },
    })

    /* La torre por causas: qué pasó con el robot hoy, por clienta y motivo (ver problems.ts) */
    const firstSeen = useMemo(readFirstSeen, [dailyReports])
    /* Hora de carga de cada reporte del día: antes de ella, faltar es lo normal */
    const importAt = useMemo(() => Object.fromEntries(Object.entries(IMPORT_LANES).flatMap(([key, lane]) => {
        const time = (pulse.response?.schedule ?? []).find(item => item.key === key)?.time ?? lane.fallback
        return lane.sections.map(section => [section, time])
    })), [pulse.response])
    const robot = useMemo(() => diagnoseRobot({ runs: allRobotRuns, reports: dailyReports, people: people.data ?? {}, firstSeen, importAt }), [allRobotRuns, dailyReports, people.data, firstSeen, importAt])
    /* Lo visto hoy por primera vez se recuerda para mañana */
    useEffect(() => {
        if (robot.newlySeen.length) saveFirstSeen(robot.newlySeen)
    }, [robot.newlySeen])
    const pieces = useMemo<PulsePieces[]>(() => pulse.response?.pieces ?? [], [pulse.response])
    /* Las vueltas de hoy del robot del portal de otra empresa (Zermat: Mi Negocio, 30-nov-2026); en Mary Kay vacío */
    const portalRuns = useMemo<PortalRun[]>(() => pulse.response?.portal_runs ?? [], [pulse.response])
    const laneNotes = useMemo(() => portalLaneNotes(portalRuns), [portalRuns])

    const schedule = useMemo<PulseLane[]>(() => {
        if (pulse.response?.schedule?.length) return pulse.response.schedule
        return data ? lanesFromDaily(data.publishing.daily) : []
    }, [pulse.response, data])

    const events = useMemo<PulseEvent[]>(() => {
        const out: PulseEvent[] = []
        const laneOf = (key: string) => schedule.find(lane => lane.key === key)
        const thumbsOf = (key: string) => {
            const lane = laneOf(key)
            const sections = lane?.sections?.length ? lane.sections : [key]
            const live = lane?.kind === 'live'
            return pieces.filter(item => sections.includes(item.section_key) && item.live === live).flatMap(item => item.thumbs).slice(0, 4)
        }

        /* Corridas de publicación de hoy. Imagen, cuadrada y video de la misma sección arrancan
           juntas y son UN hecho: se juntan por sección y cuarto de hora. Fuera de México no se
           cuentan (son de todos los países): abajo se cuentan SUS piezas. De otra empresa (Zermat),
           sólo las de SUS carriles (sus secciones sólo son suyas), juntas por carril: las cinco
           secciones de «Piezas en vivo» son un hecho, el de la corrida de las 8:00 o el de las 19:30. */
        const ownSections = isDefaultCompany(company) ? null : new Set(schedule.flatMap(lane => lane.sections ?? []))
        const ownLane = (run: IPostRenderRun) => {
            if (!ownSections) return undefined
            const lanes = schedule.filter(lane => lane.sections?.includes(run.section_key))
            return [...lanes].filter(lane => lane.time <= clock(run.started_at)).pop() ?? lanes[0]
        }
        const runs = (Array.isArray(renderRuns.response) ? renderRuns.response : [])
            // En la de Mary Kay no entran las de otra empresa (sus secciones llevan su prefijo: `zermat_…`)
            .filter(run => machinery ? !OTHER_COMPANY_SECTION.test(run.section_key) : ownSections?.has(run.section_key) ?? false)
            .filter(run => isToday(run.started_at))
        const grouped = new Map<string, IPostRenderRun[]>()
        runs.forEach(run => {
            const slot = Math.floor(new Date(run.started_at).getTime() / (15 * 60_000))
            const own = ownLane(run)
            const key = own ? `${own.key}||${slot}` : `${run.section_key}|${run.sub_section ?? ''}|${slot}`
            grouped.set(key, [...(grouped.get(key) ?? []), run])
        })
        grouped.forEach((group, key) => {
            const first = group[0]
            const total = group.reduce((sum, run) => sum + run.total_jobs, 0)
            const ok = group.reduce((sum, run) => sum + run.succeeded_jobs, 0)
            const failed = group.reduce((sum, run) => sum + run.failed_jobs, 0)
            const active = group.some(run => run.status === 'queued' || run.status === 'running')
            const lane = ownLane(first) ?? laneOf(first.section_key)
            const live = lane?.kind === 'live' || first.section_key.startsWith('live_')
            const name = lane?.label ?? first.section_name
            const formats = [...new Set(group.map(run => ARTIFACT[run.artifact] ?? run.artifact))].join(' + ')
            const errors = group.map(run => run.error_summary).filter(Boolean).join(' · ')

            out.push({
                id: `run-${key}`,
                at: first.started_at,
                time: clock(first.started_at),
                group: live ? 'live' : 'publishing',
                tag: live ? 'En vivo' : 'Publicaciones',
                tone: failed > 0 ? (ok === 0 ? 'bad' : 'warn') : live ? 'live' : 'ok',
                title: active ? `${name}: generando… ${ok} de ${total}` : total === 0 ? `${name}: hoy no le tocó a nadie` : `${name}: ${ok} de ${total} piezas`,
                text: [
                    total === 0 ? 'Corrió y no encontró a quién hacerle pieza. La mayoría de los días es lo normal.' : `En ${formats}.`,
                    failed > 0 ? `${plural(failed, 'falló', 'fallaron')}.` : '',
                    errors,
                    first.trigger_source === 'manual' ? `Lanzada a mano${first.triggered_by ? ` por ${first.triggered_by}` : ''}.` : '',
                ].filter(Boolean).join(' '),
                thumbs: thumbsOf(ownLane(first)?.key ?? first.section_key),
                actions: [{ label: failed > 0 ? 'Relanzar en Publicaciones' : 'Ver en Publicaciones', to: APP_ROUTES.POSTS.DASHBOARD }],
            })
        })

        /* Las piezas de hoy de las clientas de ese país o empresa (fuera de México o de Mary Kay) */
        if (!machinery) {
            pieces.forEach(item => out.push({
                id: `pieces-${item.section_key}-${item.live ? 'live' : 'batch'}`,
                at: item.last_at ?? new Date().toISOString(),
                time: clock(item.last_at),
                group: item.live ? 'live' : 'publishing',
                tag: item.live ? 'En vivo' : 'Publicaciones',
                tone: item.live ? 'live' : 'ok',
                title: `${item.section_name}: ${plural(item.posts, 'pieza', 'piezas')}`,
                text: `Para ${plural(item.clients, 'clienta', 'clientas')}.`,
                thumbs: item.thumbs.slice(0, 4),
                actions: [{ label: 'Ver en Publicaciones', to: APP_ROUTES.POSTS.DASHBOARD }],
            }))
        }

        /* Una descarga con cuentas sin bajar deja de ser aviso cuando sus reportes del día ya están
           completos: el reintento las recuperó y no queda nada por hacer. El 8-oct-2026 la torre decía
           «1 por atender» todo el día por una cuenta que el reintento ya había bajado. */
        const reportOf = new Map(dailyReports.map(report => [report.section_key, report]))
        const recovered = (sections: string[]) => {
            /* La corrida nombra sus secciones como el robot («sales_midday»); la torre, como la API («early_midday») */
            const tracked = sections.flatMap(section => reportOf.get(dailySectionOf(section)) ?? [])
            return tracked.length > 0 && tracked.every(dailyDone)
        }

        /* Corridas del robot de hoy (sólo entra al portal de México) */
        const todayRobotRuns = (machinery && Array.isArray(robotRuns.response) ? robotRuns.response : []).filter(run => isToday(run.queued_at ?? run.finished_at))
        todayRobotRuns.forEach(run => {
            const names = (run.sections ?? []).map(section => ROBOT_SECTION[section] ?? section).join(' + ') || 'reportes'
            const result = run.result
            const done = run.status !== 'queued' && run.status !== 'running'
            const retry = !!run.clients?.length
            /* Las fallas de un reporte que su portal no le ofrece (`not_offered`) no cuentan: no hay nada que reintentar */
            const notOffered = (result?.failures ?? []).filter(failure => failure.not_offered && failure.status === 'failed').length
            const missed = Math.max(0, (result?.failed ?? 0) - notOffered)
            const later = missed > 0 && fetchedLater(run, todayRobotRuns)
            const back = missed > 0 && (later || recovered(run.sections ?? []))
            out.push({
                id: `robot-${run.run_id}`,
                at: run.finished_at ?? run.queued_at ?? new Date().toISOString(),
                time: clock(run.finished_at ?? run.queued_at),
                group: 'reports',
                tag: 'Robot',
                tone: !done ? 'plain' : run.status === 'failed' || run.status === 'rejected' ? 'bad' : missed > 0 && !back ? 'warn' : 'ok',
                title: !done ? `${retry ? 'Reintento' : 'Descarga'} de ${names}: en curso` : result ? `${retry ? 'Reintento' : 'Descarga'} de ${names}: ${result.uploaded} de ${result.total} archivos` : `${retry ? 'Reintento' : 'Descarga'} de ${names}`,
                text: [
                    retry ? `Sólo ${plural(run.clients!.length, 'cuenta', 'cuentas')}, una por una.` : 'Una entrada al portal por clienta.',
                    missed > 0 ? `${plural(missed, 'cuenta quedó', 'cuentas quedaron')} sin bajar${later ? ` y una corrida posterior ya ${missed === 1 ? 'la' : 'las'} bajó.` : back ? ` y el reintento ya ${missed === 1 ? 'la' : 'las'} recuperó: el reporte está completo.` : '; entran al reintento.'}` : '',
                    result && result.skipped > 0 ? `${result.skipped} ya estaban.` : '',
                    notOffered > 0 ? `${plural(notOffered, 'reporte no se cuenta', 'reportes no se cuentan')}: su portal no lo ofrece.` : '',
                    run.error ?? '',
                ].filter(Boolean).join(' '),
                actions: [{ label: 'Ver corridas', to: APP_ROUTES.REPORTS.DASHBOARD }],
            })
        })

        /* Reportes ya cargados hoy */
        dailyReports.filter(report => isToday(report.last_at)).forEach(report => {
            const complete = dailyDone(report)
            /* Antes de su hora de carga, que falten es lo normal: se dice cuándo entra */
            const early = !complete && !afterImport(importAt, report.section_key)
            out.push({
                id: `report-${report.section_key}`,
                at: report.last_at as string,
                time: clock(report.last_at),
                group: 'reports',
                tag: 'Reportes',
                tone: complete ? 'ok' : early ? 'plain' : 'warn',
                title: `${report.name}: ${dailyHeadline(report)}`,
                text: early ? `Se carga a las ${importAt[report.section_key]}; lo de ahora son cargas sueltas.` : [
                    complete ? (report.empty ? 'Bajaron todos.' : 'El import cerró completo.') : `Faltan ${dailyMissing(report)}${robot.explained[report.section_key]?.length ? `: ${namesByLabel(robot.explained[report.section_key])}` : ''}.`,
                    report.rejected > 0 ? `${plural(report.rejected, 'archivo rechazado', 'archivos rechazados')}.` : 'Sin rechazos.',
                ].join(' '),
                actions: complete || early ? undefined : [{ label: 'Ver las que faltan', to: APP_ROUTES.REPORTS.DASHBOARD }],
            })
        })

        /* Lo que tenía que salir y no salió */
        data?.publishing.daily.filter(section => section.today_status === 'missing').forEach(section => {
            const [h, m] = section.scheduled_at.split(':').map(Number)
            const at = new Date(); at.setHours(h, m, 0, 0)
            out.push({
                id: `missing-${section.key}`,
                at: at.toISOString(),
                time: section.scheduled_at,
                group: 'publishing',
                tag: 'No salió',
                tone: 'bad',
                title: `${section.name} no ha salido hoy`,
                text: `Le tocaba a las ${section.scheduled_at} y no hay una corrida completa${section.failed_jobs ? ` (${plural(section.failed_jobs, 'trabajo fallido', 'trabajos fallidos')} este mes)` : ''}.`,
                actions: [{ label: 'Relanzar en Publicaciones', to: APP_ROUTES.POSTS.DASHBOARD }],
            })
        })

        /* Lo atrasado de Entregas del mes (el cierre, los carriles en vivo y las clientas por poner al corriente) */
        if (machinery && deliveries.response) {
            deliveries.response.alerts.forEach(alert => out.push(deliveryEvent(alert, deliveries.response!.generated_at)))
        }

        /* Las vueltas del robot de otra empresa (Zermat). El id empieza con `run-<carril>|` para que el calendario lo dé por corrido */
        portalRuns.forEach(run => out.push(portalRunEvent(run, portalRuns)))

        data?.service_requests.latest.forEach(task => out.push(taskEvent(task, 'request')))
        data?.corrections.latest.forEach(task => out.push(taskEvent(task, 'correction')))
        data?.whatsapp_tickets?.items.forEach(ticket => out.push(ticketEvent(ticket)))

        /* Lo de hoy primero y del más reciente al más viejo; lo arrastrado de otros días, al final */
        return out.sort((a, b) => Number(!!a.carried) - Number(!!b.carried) || b.at.localeCompare(a.at))
    }, [renderRuns.response, robotRuns.response, dailyReports, data, schedule, pieces, machinery, robot.explained, importAt, deliveries.response, portalRuns])

    /* Lo que hay que atender, por causa: el robot y los reportes ya vienen agrupados por clienta y motivo; lo demás
       (publicaciones, lo que no salió, pedidos y correcciones) es un hecho por tarjeta */
    const problems = useMemo<PulseProblem[]>(() => {
        const others = events
            .filter(event => event.group !== 'reports' && (event.tone === 'bad' || event.tone === 'warn'))
            .map(event => ({ id: event.id, tone: event.tone as 'bad' | 'warn', tag: event.tag, title: event.title, what: event.text, actions: event.actions }))
        return [...robot.problems, ...portalProblems(portalRuns), ...others].sort((a, b) => Number(a.tone !== 'bad') - Number(b.tone !== 'bad'))
    }, [events, robot.problems, portalRuns])

    return {
        loading: overview.loading && !data,
        country,
        company,
        /** El robot y las corridas se cuentan aquí (México, Mary Kay); en otro país o empresa, sólo lo suyo */
        machinery,
        /** La empresa tiene portal (Mary Kay): reportes del día, robot y novedades. Otra empresa no los tiene */
        hasPortal,
        overview: data,
        dailyReports,
        schedule,
        /** El calendario completo sólo llega de `/pulse`; sin él se avisa que es parcial (otra empresa puede no tener carriles) */
        scheduleIsPartial: !pulse.response?.schedule?.length && isDefaultCompany(company),
        pieces,
        liveNews: liveNews.response,
        events,
        /** Lo que hay que atender, una tarjeta por CAUSA (no por corrida) */
        problems,
        /** Lo que falló hoy y ya se arregló solo */
        resolved: robot.resolved,
        /** Por reporte del día: a quién le falta y por qué */
        explained: robot.explained,
        /** Hora de carga de cada reporte del día */
        importAt,
        /** Cómo le fue hoy a cada carril del robot de otra empresa (Zermat), para el calendario */
        laneNotes,
    }
}

/* ---------- El robot del portal de otra empresa (Zermat: Mi Negocio) ---------- */

/** Las secciones de otra empresa (las de Zermat empiezan con `zermat_`): no son de la torre de Mary Kay */
const OTHER_COMPANY_SECTION = /^zermat_/

const runOk = (run: PortalRun) => run.status === 'ok'

/** La primera vuelta buena DESPUÉS de esta (de cualquier carril o a mano): si existe, la falla ya se recuperó */
const recoveredBy = (run: PortalRun, runs: PortalRun[]) =>
    runs.find(other => runOk(other) && other.started_at > run.started_at && other.account === run.account)

const runSummaryText = (run: PortalRun) => {
    const s = run.summary ?? {}
    const parts = [
        s.people != null ? `${s.people} personas` : '',
        s.bought_month != null ? `${s.bought_month} compraron este mes` : '',
        s.new_month != null ? `${s.new_month} ${s.new_month === 1 ? 'nueva' : 'nuevas'} del mes` : '',
        s.created ? `${s.created} ${s.created === 1 ? 'entró' : 'entraron'} a Eyplease+` : '',
        s.rank_ups ? `${s.rank_ups} ${s.rank_ups === 1 ? 'ascenso' : 'ascensos'}` : '',
    ].filter(Boolean)
    const boletin = Object.entries(s.boletin ?? {}).map(([month, state]) => `boletín ${month}: ${state}`)
    return [...parts, ...boletin].join(' · ')
}

/** Por carril del calendario, cómo le fue hoy (la última vuelta de ese carril manda) */
const portalLaneNotes = (runs: PortalRun[]): Record<string, LaneNote> => {
    const notes: Record<string, LaneNote> = {}
    runs.forEach(run => {
        if (runOk(run)) {
            notes[run.lane] = { state: 'ok', note: run.summary?.people != null ? `Bajó ${run.summary.people} personas` : 'Bajó su grupo' }
            return
        }
        const later = recoveredBy(run, runs)
        notes[run.lane] = later
            ? { state: 'recovered', note: `Falló; la recuperó la vuelta de las ${clock(later.started_at)}` }
            : { state: 'bad', note: run.status === 'login_rejected' ? 'Su portal rechazó el acceso' : 'Falló: no pudo bajar su grupo' }
    })
    return notes
}

/** Un hecho del pulso por cada vuelta del robot */
const portalRunEvent = (run: PortalRun, runs: PortalRun[]): PulseEvent => {
    const ok = runOk(run)
    const later = ok ? undefined : recoveredBy(run, runs)
    const who = run.name ?? run.account ?? 'su líder'
    return {
        id: `run-${run.lane}|${run.id}`,
        at: run.started_at,
        time: clock(run.started_at),
        group: 'reports',
        tag: 'Robot',
        tone: ok ? 'ok' : later ? 'warn' : 'bad',
        title: `Robot de Mi Negocio · ${who}: ${ok ? 'bajó su grupo' : run.status === 'login_rejected' ? 'su portal rechazó el acceso' : 'no pudo bajar su grupo'}`,
        text: ok
            ? `${runSummaryText(run)}${run.trigger === 'reintento' ? ' · reintento' : ''}`
            : `${run.message ?? 'Sin detalle.'}${later ? ` La recuperó la vuelta de las ${clock(later.started_at)}.` : ''}`,
        thumbs: [],
        actions: [],
    }
}

/** Lo que hay que atender del robot: una líder cuya última vuelta falló y nada la ha recuperado */
const portalProblems = (runs: PortalRun[]): PulseProblem[] => {
    const lastByAccount = new Map<string, PortalRun>()
    runs.forEach(run => lastByAccount.set(run.account ?? run.id, run))
    return [...lastByAccount.values()].filter(run => !runOk(run)).map(run => ({
        id: `portal-${run.account ?? run.id}`,
        tone: 'bad' as const,
        tag: 'Robot',
        title: run.status === 'login_rejected'
            ? `Mi Negocio rechazó el acceso de ${run.name ?? run.account}`
            : `El robot de Mi Negocio falló para ${run.name ?? run.account}`,
        what: run.message ?? 'Sin detalle.',
        todo: run.status === 'login_rejected'
            ? 'Su usuario o contraseña del portal cambió: captura el nuevo en su ficha («Acceso a Mi Negocio»).'
            : 'Se vuelve a intentar solo en el siguiente reintento (7:40, 19:40 o 20:40).',
    }))
}

export default usePulse
