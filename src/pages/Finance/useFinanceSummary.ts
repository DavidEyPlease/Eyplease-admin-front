import { API_ROUTES } from "@/constants/api"
import useFetchQuery from "@/hooks/useFetchQuery"
import { FinanceSummary } from "@/interfaces/finance"
import { queryKeys } from "@/utils/queryKeys"
import useCompanyStore from "@/store/company"

/**
 * Financial summary (year series + portfolio aggregates + selected-month
 * metrics), computed server-side. Filterable by year and month.
 */
export const useFinanceSummary = (year: number, month: number) => {
    /* De la empresa que se mira: clientas, cuotas e ingresos de Zermat no se suman en los de Mary Kay */
    const company = useCompanyStore(state => state.company)
    const { response, loading, isRefetching, error, fetchRetry } = useFetchQuery<FinanceSummary>(
        API_ROUTES.FINANCE.SUMMARY,
        {
            queryParams: { year, month, company },
            customQueryKey: queryKeys.list("finance-summary", { year, month, company }),
        }
    )

    return { summary: response, loading, isRefetching, error, fetchRetry }
}

export default useFinanceSummary
