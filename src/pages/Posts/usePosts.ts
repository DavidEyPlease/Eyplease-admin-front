import { useRef } from 'react'
import { toast } from 'sonner'

import { API_ROUTES } from '@/constants/api'
import { Company, DEFAULT_COMPANY } from '@/constants/companies'
import useFetchQuery from '@/hooks/useFetchQuery'
import useRequestQuery from '@/hooks/useRequestQuery'
import { DeliveriesResponse } from '@/interfaces/deliveries'
import { OperationResponse, ProductionAgentKey, ProductionSamples } from '@/interfaces/operation'
import {
    IClientCoverageResponse,
    IPostRenderRun,
    IPostsCoverageResponse,
    IPublishPostsPayload,
    PostArtifact,
} from '@/interfaces/posts'
import { queryKeys } from '@/utils/queryKeys'
import { ACTIVE_RUN_STATUSES, CLIENTS_PER_PAGE, currentPeriod, periodToMonthNumber, RUNS_POLL_INTERVAL_MS } from './page-utils'

const COVERAGE_STALE_TIME_MS = 60_000

const coverageKey = (period: string, newsletter: string | undefined, company: Company) => queryKeys.list('posts/coverage', { period, newsletter, company })
const clientCoverageKey = (params: Record<string, unknown>) => queryKeys.list('posts/coverage/clients', params)
const RUNS_QUERY_KEY = queryKeys.generic('posts/render-runs')
const DELIVERIES_QUERY_KEY = queryKeys.generic('posts/deliveries')
const OPERATION_QUERY_KEY = queryKeys.generic('posts/operation')

const EMPTY_COVERAGE: IPostsCoverageResponse = {
    period: '',
    snapshot_at: null,
    current_target_period: '',
    sections: [],
}

/** `company`: las secciones de esa empresa (la API, sin ella, da las de Mary Kay) */
export const usePostsCoverage = (period: string, newsletter?: string, company: Company = DEFAULT_COMPANY) => {
    const { response, loading, isRefetching } = useFetchQuery<IPostsCoverageResponse>(API_ROUTES.POSTS.COVERAGE, {
        queryParams: { period, newsletter, company },
        customQueryKey: coverageKey(period, newsletter, company),
        staleTime: COVERAGE_STALE_TIME_MS,
    })

    return {
        coverage: response ?? EMPTY_COVERAGE,
        loading,
        isRefetching,
    }
}

/** `company`: sólo las clientas de esa empresa (la API, sin ella, da las de Mary Kay) */
export const useClientCoverage = (period: string, page: number, newsletter?: string, search?: string, company: Company = DEFAULT_COMPANY) => {
    const queryParams = { period, page, perPage: CLIENTS_PER_PAGE, newsletter, search, company }

    const { response, loading, isRefetching } = useFetchQuery<IClientCoverageResponse>(API_ROUTES.POSTS.CLIENT_COVERAGE, {
        queryParams,
        customQueryKey: clientCoverageKey(queryParams),
        staleTime: COVERAGE_STALE_TIME_MS,
    })

    /* Cada página y cada búsqueda son una queryKey distinta, así que sin esto la
       tabla se desmonta y da un salto. Se retiene la última respuesta y se atenúa. */
    const lastResponse = useRef<IClientCoverageResponse | null>(null)
    if (response) lastResponse.current = response

    const data = response ?? lastResponse.current

    return {
        clientCoverage: data,
        /* Solo es carga "de verdad" la primera, cuando aún no hay nada que mostrar */
        loading: loading && !data,
        updating: (loading || isRefetching) && !!data,
    }
}

/**
 * Polling condicional: solo mientras haya lotes en queued/running.
 * Mismo patrón que useDownloadRuns en /reportes.
 */
export const usePostRenderRuns = () => {
    const { response, loading } = useFetchQuery<IPostRenderRun[]>(API_ROUTES.POSTS.RUNS, {
        customQueryKey: RUNS_QUERY_KEY,
        refetchInterval: (data) => {
            const runs = data as IPostRenderRun[] | undefined
            return runs?.some(run => ACTIVE_RUN_STATUSES.includes(run.status)) ? RUNS_POLL_INTERVAL_MS : false
        },
    })

    return { runs: response ?? [], loading }
}

/**
 * Publicación. Se manda una petición por sección a propósito: el controlador
 * responde 422 del lote completo si alguna sección tiene has_posts = false, y
 * encadena todo en un único Bus::chain secuencial.
 */
export const usePublishPosts = (period: string) => {
    const { request, requestState } = useRequestQuery({
        invalidateQueries: [RUNS_QUERY_KEY, queryKeys.listBase('posts/coverage')],
    })

    const publish = async (sectionKeys: string[], artifacts: PostArtifact[]) => {
        if (!sectionKeys.length || !artifacts.length) return false

        const month = periodToMonthNumber(period)
        const results = await Promise.allSettled(
            sectionKeys.map(sectionKey => {
                const payload: IPublishPostsPayload = { month, artifacts, section_keys: [sectionKey] }
                return request('POST', API_ROUTES.POSTS.PUBLISH_NEWSLETTER, payload)
            }),
        )

        const failed = results.filter(result => result.status === 'rejected').length

        if (failed === sectionKeys.length) {
            toast.error('No se pudo encolar ninguna sección')
            return false
        }

        if (failed) {
            toast.warning(`${sectionKeys.length - failed} secciones encoladas · ${failed} fallaron`)
            return true
        }

        toast.success(
            sectionKeys.length === 1
                ? 'Sección encolada para publicación'
                : `${sectionKeys.length} secciones encoladas para publicación`,
        )
        return true
    }

    return { publish, publishing: requestState.loading }
}

/**
 * Generar sólo lo de una clienta: una petición por sección, cada una con sus propios
 * formatos y acotada a ella (`client_id`). El job sólo crea lo que le falta.
 */
export const usePublishForClient = (period: string) => {
    const { request, requestState } = useRequestQuery({
        invalidateQueries: [RUNS_QUERY_KEY, queryKeys.listBase('posts/coverage'), queryKeys.listBase('posts/coverage/clients')],
        onError: () => undefined,
    })

    const publishForClient = async (clientId: string, clientName: string, sections: { sectionKey: string, artifacts: PostArtifact[] }[]) => {
        if (!sections.length) return false

        const month = periodToMonthNumber(period)
        const results = await Promise.allSettled(
            sections.map(section => request('POST', API_ROUTES.POSTS.PUBLISH_NEWSLETTER, {
                month,
                artifacts: section.artifacts,
                section_keys: [section.sectionKey],
                client_id: clientId,
            })),
        )
        const failed = results.filter(result => result.status === 'rejected').length

        if (failed === sections.length) toast.error(`No se pudo generar lo de ${clientName}`)
        else if (failed) toast.warning(`${clientName}: ${sections.length - failed} secciones encoladas · ${failed} fallaron`)
        else toast.success(`${clientName}: ${sections.length === 1 ? 'sección encolada' : `${sections.length} secciones encoladas`}`)

        return failed < sections.length
    }

    return { publishForClient, publishingClient: requestState.loading }
}

/**
 * Apagar a propósito una sección o subsección (sub null = toda la sección), o volver a
 * encenderla. Es informativo: deja de contar como faltante, no detiene ningún job.
 */
export const usePostPauses = () => {
    const { request, requestState } = useRequestQuery({
        invalidateQueries: [queryKeys.listBase('posts/coverage')],
        // El aviso de error lo da cada acción con su propio texto.
        onError: () => undefined,
    })

    const pause = async (sectionKey: string, subSection: string | null, reason: string) => {
        try {
            await request('POST', API_ROUTES.POSTS.PAUSES, { section_key: sectionKey, sub_section: subSection, reason })
            toast.success('Apagada a propósito: ya no cuenta como faltante')
            return true
        } catch {
            toast.error('No se pudo apagar')
            return false
        }
    }

    const resume = async (sectionKey: string, subSection: string | null) => {
        try {
            await request('POST', API_ROUTES.POSTS.PAUSES_RESUME, { section_key: sectionKey, sub_section: subSection })
            toast.success('Encendida de nuevo')
            return true
        } catch {
            toast.error('No se pudo encender')
            return false
        }
    }

    return { pause, resume, saving: requestState.loading }
}

/** Entregas del mes. La API lo guarda 10 min; aquí se pide de nuevo cada 2 mientras la página está abierta. */
export const useDeliveries = () => {
    const { response, loading, isRefetching } = useFetchQuery<DeliveriesResponse>(API_ROUTES.POSTS.DELIVERIES, {
        customQueryKey: DELIVERIES_QUERY_KEY,
        staleTime: 60_000,
        refetchInterval: 2 * 60_000,
    })

    return { deliveries: response, loading: loading && !response, isRefetching }
}

/** Operación: se pide cada 2 minutos mientras la pestaña está abierta (la API la guarda 5). */
export const useOperation = (enabled: boolean) => {
    const { response, loading, isRefetching } = useFetchQuery<OperationResponse>(API_ROUTES.POSTS.OPERATION, {
        customQueryKey: OPERATION_QUERY_KEY,
        staleTime: 60_000,
        refetchInterval: 2 * 60_000,
        enabled,
    })

    return { operation: response, loading: loading && !response, isRefetching }
}

/** El arte revisado del cierre: pesa (imágenes), así que sólo se pide al abrir «Ver el arte». */
export const useProductionSamples = (period: string, section?: string) => {
    const { response, loading, error, fetchRetry } = useFetchQuery<ProductionSamples>(API_ROUTES.POSTS.OPERATION_SAMPLES, {
        queryParams: { period, section },
        customQueryKey: queryKeys.list('posts/operation/samples', { period, section }),
        staleTime: 30 * 60_000,
        enabled: !!section,
    })
    return { samples: response, loading: loading && !response, error, fetchRetry }
}

/** «Ver el arte» de un carril en vivo: las plantillas de sus diseños del mes. Sólo se pide al abrir la galería. */
export const useLiveSamples = (lane?: string) => {
    const { response, loading, error, fetchRetry } = useFetchQuery<ProductionSamples>(API_ROUTES.POSTS.OPERATION_SAMPLES, {
        queryParams: { lane },
        customQueryKey: queryKeys.list('posts/operation/samples', { lane }),
        staleTime: 10 * 60_000,
        enabled: !!lane,
    })
    return { samples: response, loading: loading && !response, error, fetchRetry }
}

/**
 * Las llaves de los agentes que reportan a Producción. La llave nueva sólo viene en la respuesta de crearla: se enseña una
 * vez y no se guarda en ningún lado del panel.
 */
export const useProductionAgents = () => {
    const { request, requestState } = useRequestQuery({
        invalidateQueries: [OPERATION_QUERY_KEY],
        onError: () => undefined,
    })

    const issue = async (agent: string, label?: string) => {
        try {
            const result = await request<{ agent: string, label?: string }, { agent: ProductionAgentKey, key: string }>('POST', API_ROUTES.POSTS.PRODUCTION_AGENTS, { agent, label })
            return result.data?.key ?? null
        } catch (error) {
            toast.error(error instanceof Error && error.message ? error.message : 'No se pudo crear la llave')
            return null
        }
    }

    const revoke = async (id: string) => {
        try {
            await request('POST', `${API_ROUTES.POSTS.PRODUCTION_AGENTS}/${id}/revoke`)
            toast.success('Llave revocada: ese agente ya no puede reportar')
            return true
        } catch {
            toast.error('No se pudo revocar la llave')
            return false
        }
    }

    return { issue, revoke, saving: requestState.loading }
}

/**
 * Lanzar una entrega del cierre: una petición por sección con SUS formatos (los Cortes son tres secciones), siempre
 * del mes en curso aunque «Qué falta» esté mirando otro.
 */
export const useLaunchClosing = () => {
    const { request, requestState } = useRequestQuery({
        invalidateQueries: [RUNS_QUERY_KEY, DELIVERIES_QUERY_KEY, queryKeys.listBase('posts/coverage')],
        onError: () => undefined,
    })

    const launch = async (sections: { sectionKey: string, artifacts: PostArtifact[] }[]) => {
        if (!sections.length) return false

        const month = periodToMonthNumber(currentPeriod())
        const results = await Promise.allSettled(sections.map(section => request('POST', API_ROUTES.POSTS.PUBLISH_NEWSLETTER, {
            month,
            artifacts: section.artifacts,
            section_keys: [section.sectionKey],
        })))
        const failed = results.filter(result => result.status === 'rejected').length

        if (failed === sections.length) toast.error('No se pudo lanzar')
        else if (failed) toast.warning(`${sections.length - failed} secciones lanzadas · ${failed} fallaron`)
        else toast.success('Lanzada: las piezas empiezan a salir')

        return failed < sections.length
    }

    return { launch, launching: requestState.loading }
}
