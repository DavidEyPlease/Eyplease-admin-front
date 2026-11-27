import { API_ROUTES } from "@/constants/api"
import useFetchQuery from "@/hooks/useFetchQuery"
import { FinanceBalance } from "@/interfaces/finance"
import { queryKeys } from "@/utils/queryKeys"
import useCompanyStore from "@/store/company"

/**
 * Income vs. expense balance for a year (12-month series + year totals),
 * computed server-side. Filterable by year.
 */
export const useFinanceBalance = (year: number) => {
    /* Lo cobrado es de la empresa que se mira; los gastos de Eyplease+ van con Mary Kay (la API no los reparte) */
    const company = useCompanyStore(state => state.company)
    const { response, loading, isRefetching, error, fetchRetry } = useFetchQuery<FinanceBalance>(
        API_ROUTES.FINANCE.BALANCE,
        {
            queryParams: { year, company },
            customQueryKey: queryKeys.list("finance-balance", { year, company }),
        }
    )

    return { balance: response, loading, isRefetching, error, fetchRetry }
}

export default useFinanceBalance
