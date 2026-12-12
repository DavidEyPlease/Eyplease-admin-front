import { API_ROUTES } from "@/constants/api";
import useFetchQuery from "@/hooks/useFetchQuery";
import { replaceRecordIdInPath } from "@/utils";
import { queryKeys } from "@/utils/queryKeys";

/** La clienta que mira una cuenta de soporte, o una que se puede elegir (SupportAccountService::clientPayload) */
export interface SupportViewedClient {
    user_id: string
    name: string
    account: string
    plan: string | null
    active: boolean
}

/** Lo que manda la API de cada cuenta de soporte (SupportAccountService::payload): nunca trae su contraseña */
export interface SupportAccount {
    id: string
    username: string
    name: string | null
    company: string
    company_name: string
    active: boolean
    last_sign_in_at: string | null
    viewing: SupportViewedClient | null
    /** Apunta a alguien que no se puede mirar (de otra empresa, borrada o que no es clienta): la app no le enseña nada */
    viewing_invalid: boolean
}

export const SUPPORT_ACCOUNTS_KEY = queryKeys.listBase('support-accounts')

export const useSupportAccounts = (enabled = true) => useFetchQuery<SupportAccount[]>(API_ROUTES.SUPPORT_ACCOUNTS.LIST, {
    customQueryKey: SUPPORT_ACCOUNTS_KEY,
    enabled,
})

/** Las clientas de SU empresa que puede mirar esa cuenta; la API ya filtra por empresa (aquí no se decide nada) */
export const useSupportCandidates = (accountId: string, search: string, enabled: boolean) => useFetchQuery<SupportViewedClient[]>(
    replaceRecordIdInPath(API_ROUTES.SUPPORT_ACCOUNTS.CANDIDATES, accountId),
    {
        queryParams: { search },
        customQueryKey: [...queryKeys.listBase('support-account-candidates'), accountId, search],
        enabled,
        staleTime: 30_000,
    },
)
