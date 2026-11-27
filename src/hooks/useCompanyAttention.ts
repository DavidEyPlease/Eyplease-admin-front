import { useQueries } from '@tanstack/react-query'

import { COMPANIES, Company } from '@/constants/companies'
import { ApiResponse } from '@/interfaces/common'
import HttpService from '@/services/http'

interface CountryAttention {
    country: string
    attention: number
}

/**
 * Cuánto hay por atender en cada empresa (solicitudes, correcciones, tickets y, en Mary Kay, archivos rechazados hoy),
 * todos los países juntos: la empresa que no se está mirando no esconde trabajo.
 */
const useCompanyAttention = (): Record<Company, number> => {
    const results = useQueries({
        queries: COMPANIES.map(option => ({
            /* La misma llave y la misma respuesta que el selector de país (CountrySwitch): una sola consulta por empresa */
            queryKey: ['admin', 'country-attention', option.value],
            staleTime: 60_000,
            refetchInterval: 120_000,
            queryFn: async () => {
                const { data } = await HttpService.get<ApiResponse<CountryAttention[]>>(`/overview/attention?company=${option.value}`)
                return data as unknown as CountryAttention[]
            },
            select: (rows: CountryAttention[]) => Array.isArray(rows) ? rows.reduce((sum, item) => sum + (item.attention ?? 0), 0) : 0,
        })),
    })

    return Object.fromEntries(COMPANIES.map((option, index) => [option.value, results[index]?.data ?? 0])) as Record<Company, number>
}

export default useCompanyAttention
