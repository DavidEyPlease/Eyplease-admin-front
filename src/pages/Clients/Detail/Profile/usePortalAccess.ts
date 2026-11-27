import { API_ROUTES } from "@/constants/api";
import useFetchQuery from "@/hooks/useFetchQuery";
import { replaceRecordIdInPath } from "@/utils";
import { queryKeys } from "@/utils/queryKeys";

/** Lo que manda la API (CompanyPortalAccessService): nunca trae la contraseña */
export interface PortalAccessState {
    portal: string
    portal_name: string
    portal_url: string
    saved: boolean
    username: string | null
    saved_at: string | null
    saved_by: string | null
    login_rejected: boolean
    last_run: { at: string, status: 'ok' | 'login_rejected' | 'failed' | string, message: string | null } | null
    /** Lo que bajó la última vuelta buena del robot (una que falla no lo borra) */
    summary: PortalSummary | null
    last_ok_at: string | null
}

/** Lo que el robot cuenta del grupo en su portal; cada dato puede faltar si el portal no lo dio */
export interface PortalSummary {
    period?: string | null
    leader_rank?: string | null
    people?: number | null
    /** Quien compró algo en el mes: «Con movimientos» de su cierre de líderes (lo que ve la líder) */
    bought_month?: number | null
    /** Quien compró el mínimo del mes («Act. Mes» / «Emprendedor Activo») */
    active_month?: number | null
    active?: number | null
    inactive?: number | null
    new_month?: number | null
    birthdays_month?: number | null
    group_purchase?: number | null
}

/** El acceso y lo que bajó el robot, con la misma llave en toda la ficha (una sola lectura) */
export const usePortalAccess = (clientId: string, enabled = true) => useFetchQuery<PortalAccessState>(
    replaceRecordIdInPath(API_ROUTES.CLIENTS.PORTAL_ACCESS, clientId),
    { customQueryKey: queryKeys.detail('client-portal-access', clientId), enabled },
)
