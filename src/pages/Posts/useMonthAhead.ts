import { toast } from 'sonner'

import { API_ROUTES } from '@/constants/api'
import useFetchQuery from '@/hooks/useFetchQuery'
import useRequestQuery from '@/hooks/useRequestQuery'
import { MonthPrepResponse } from '@/interfaces/monthAhead'
import { queryKeys } from '@/utils/queryKeys'

const aheadKey = (period: string) => queryKeys.list('month-prep', { period })

/**
 * Lo que pide el mes que viene (`GET month-prep`). La API lo guarda por hora y lo vuelve a revisar sola en cuanto se guarda
 * o se borra una plantilla (Template::booted), así que al subir un diseño basta con volver a pedirlo.
 */
export const useMonthAhead = (period: string, enabled: boolean) => {
    const { response, loading, isRefetching, error, fetchRetry } = useFetchQuery<MonthPrepResponse>(API_ROUTES.MONTH_PREP.INDEX, {
        queryParams: { period },
        customQueryKey: aheadKey(period),
        staleTime: 60_000,
        refetchInterval: 5 * 60_000,
        enabled,
    })

    return { data: response, loading: loading && !response, isRefetching, error, retry: fetchRetry }
}

/**
 * Las marcas a mano que ya guarda «Preparar el mes» (system_settings): `part:<llave>` en una pieza («Su base ya está», «Se
 * usa la del año pasado») o la llave de un renglón (el boletín dinámico). `null` quita la marca.
 */
export const useMonthAheadMark = (period: string) => {
    const { request, requestState } = useRequestQuery({
        invalidateQueries: [aheadKey(period)],
        onError: () => undefined,
    })

    const mark = async (key: string, state: 'done' | 'skip' | null, note?: string) => {
        try {
            await request('POST', API_ROUTES.MONTH_PREP.MARKS, { period, key, state, note: note ?? null })
            toast.success(state === null ? 'Se quitó la marca' : state === 'done' ? 'Marcado como listo' : 'Marcado: no va este mes')
            return true
        } catch {
            toast.error('No se pudo guardar la marca')
            return false
        }
    }

    return { mark, marking: requestState.loading }
}
