/**
 * Hooks del modulo de WhatsApp.
 *
 * Todo pasa por /admin/whatsapp/*: la API lee la base del bot y le delega los
 * envios. El navegador nunca ve la clave interna del bot.
 */
import { useCallback, useEffect, useMemo, useState } from "react"
import { useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import useFetchQuery from "@/hooks/useFetchQuery"
import useRequestQuery from "@/hooks/useRequestQuery"
import {
    WaAdFlow,
    WaAdFlowStepKey,
    WaClientCardResponse,
    WaConversation,
    WaConversationSummary,
    WaInboxGroup,
    WaInboxMode,
    WaPaymentProposal,
    WaPaymentRegister,
    WaQuickReplies,
    WaStats,
    WaTemplate,
    WaTemplateSend,
    WaTicket,
    WaTicketStatus,
} from "@/interfaces/whatsapp"

/** Un chat abierto se refresca solo; sin esto habria que recargar a mano. */
const LIVE_REFRESH_MS = 15_000

export interface Paginated<T> {
    current_page: number
    items: T[]
    per_page: number
    total_items: number
    last_page: number
    is_last_page: boolean
}


/**
 * HttpService lanza el cuerpo JSON del error, no un Error: el mensaje que puso
 * la API viene en `.message`. Sin esto el usuario solo ve "error interno" y no
 * se entera de que el problema es el bot, la ventana de 24 h o el permiso.
 */
function showServerError(error: unknown) {
    const message =
        typeof error === "object" && error !== null && "message" in error
            ? String((error as { message?: unknown }).message ?? "")
            : ""
    toast.error(message || "No se pudo completar la acción.")
}

/** El reloj de la pantalla: avanza solo cada `everyMs` (la cuenta regresiva de la ventana de 24 h). */
export function useNow(everyMs = 30_000): number {
    const [now, setNow] = useState(() => Date.now())
    useEffect(() => {
        const timer = setInterval(() => setNow(Date.now()), everyMs)
        return () => clearInterval(timer)
    }, [everyMs])
    return now
}

/** El bot rechazó el envío porque la ventana de 24 h ya se cerró (el chat lo sabrá al refrescarse). */
function isWindowClosedError(error: unknown): boolean {
    return typeof error === "object" && error !== null
        && (error as { errors?: { code?: unknown } }).errors?.code === "window_closed"
}

export const WA_KEYS = {
    conversations: (filters: object) => ["wa", "conversations", filters] as const,
    conversation: (waId: string) => ["wa", "conversation", waId] as const,
    client: (waId: string) => ["wa", "client", waId] as const,
    tickets: (filters: object) => ["wa", "tickets", filters] as const,
    stats: ["wa", "stats"] as const,
    templates: ["wa", "templates"] as const,
    quickReplies: (waId: string) => ["wa", "quick-replies", waId] as const,
    adFlow: (waId: string) => ["wa", "ad-flow", waId] as const,
    paymentProposal: (waId: string) => ["wa", "payment-proposal", waId] as const,
}

export function useWaStats() {
    return useFetchQuery<WaStats>("/whatsapp/stats", {
        customQueryKey: WA_KEYS.stats,
        refetchInterval: LIVE_REFRESH_MS,
    })
}

/** Al buscar se busca en TODOS los chats: quien busca un nombre no sabe en qué pestaña está. */
export function useWaConversations(mode: WaInboxMode, search: string, group: WaInboxGroup) {
    const queryParams = useMemo(
        () => ({
            ...(mode === "all" ? {} : { mode }),
            ...(search ? { search } : group === "all" ? {} : { group }),
            per_page: 50,
        }),
        [mode, search, group]
    )

    return useFetchQuery<Paginated<WaConversationSummary>>("/whatsapp/conversations", {
        queryParams,
        customQueryKey: WA_KEYS.conversations(queryParams),
        refetchInterval: LIVE_REFRESH_MS,
    })
}

export function useWaConversation(waId: string | null) {
    return useFetchQuery<WaConversation>(`/whatsapp/conversations/${waId}`, {
        enabled: !!waId,
        customQueryKey: WA_KEYS.conversation(waId ?? ""),
        refetchInterval: waId ? LIVE_REFRESH_MS : false,
    })
}

/** Ficha del cliente: quien es, su plan y como va de pagos. */
export function useWaClientCard(waId: string | null) {
    return useFetchQuery<WaClientCardResponse>(`/whatsapp/conversations/${waId}/client`, {
        enabled: !!waId,
        customQueryKey: WA_KEYS.client(waId ?? ""),
        staleTime: 60_000,
    })
}

export function useWaTickets(status?: WaTicketStatus) {
    const queryParams = useMemo(() => (status ? { status } : {}), [status])

    return useFetchQuery<Paginated<WaTicket>>("/whatsapp/tickets", {
        queryParams,
        customQueryKey: WA_KEYS.tickets(queryParams),
    })
}

/** Las plantillas de Meta (se piden al abrir el selector, no con cada chat). */
export function useWaTemplates(enabled = true) {
    return useFetchQuery<WaTemplate[]>("/whatsapp/templates", {
        customQueryKey: WA_KEYS.templates,
        staleTime: 5 * 60_000,
        enabled,
    })
}

/**
 * Las respuestas rápidas del chat, con su saludo por la hora y su nombre ya puestos. Se piden al abrir el
 * menú (el saludo cambia con la hora), no con cada chat.
 */
export function useWaQuickReplies(waId: string | null, enabled: boolean) {
    return useFetchQuery<WaQuickReplies>(`/whatsapp/conversations/${waId}/quick-replies`, {
        enabled: !!waId && enabled,
        customQueryKey: WA_KEYS.quickReplies(waId ?? ""),
        staleTime: 0,
    })
}

/** La bienvenida y el seguimiento de un chat de anuncio: lo que se mandaría (se pide al abrir la vista previa). */
export function useWaAdFlow(waId: string | null, enabled: boolean) {
    return useFetchQuery<WaAdFlow>(`/whatsapp/conversations/${waId}/ad-flow`, {
        enabled: !!waId && enabled,
        customQueryKey: WA_KEYS.adFlow(waId ?? ""),
        staleTime: 0,
    })
}

/** Lo que propone «Registrar pago»: su cuenta, el mes más viejo que debe y su monto. */
export function useWaPaymentProposal(waId: string | null, enabled: boolean) {
    return useFetchQuery<WaPaymentProposal>(`/whatsapp/conversations/${waId}/payment-proposal`, {
        enabled: !!waId && enabled,
        customQueryKey: WA_KEYS.paymentProposal(waId ?? ""),
        staleTime: 0,
    })
}

/** Acciones que escriben: van al bot a traves de la API. */
export function useWaActions(waId: string | null) {
    const queryClient = useQueryClient()
    const [busy, setBusy] = useState(false)
    const { request } = useRequestQuery({ onError: showServerError })

    const refreshThread = useCallback(() => {
        if (!waId) return
        queryClient.invalidateQueries({ queryKey: WA_KEYS.conversation(waId) })
        queryClient.invalidateQueries({ queryKey: ["wa", "conversations"] })
        queryClient.invalidateQueries({ queryKey: WA_KEYS.stats })
    }, [queryClient, waId])

    /** Devuelve true solo si la acción llegó al bot: quien llama decide qué
     *  hacer (p. ej. no borrar el mensaje que la persona escribió). */
    const run = useCallback(
        async (url: string, body?: object): Promise<boolean> => {
            if (!waId) return false
            setBusy(true)
            try {
                await request("POST", url, body)
                refreshThread()
                return true
            } catch (error) {
                // onError ya avisó al usuario; aquí solo evitamos que la
                // promesa quede sin manejar y rompa la vista. Si fue la ventana
                // de 24 h, se refresca el chat para que aparezca el candado.
                if (isWindowClosedError(error)) refreshThread()
                return false
            } finally {
                setBusy(false)
            }
        },
        [request, refreshThread, waId]
    )

    const sendText = useCallback(
        (text: string) => run(`/whatsapp/conversations/${waId}/send`, { text }),
        [run, waId]
    )

    /** Un archivo con su pie opcional. Igual que el texto, tomar el chat es efecto del bot. */
    const sendFile = useCallback(
        (file: File, caption: string) => {
            const body = new FormData()
            body.append("file", file)
            if (caption) body.append("caption", caption)
            return run(`/whatsapp/conversations/${waId}/send-media`, body)
        },
        [run, waId]
    )

    const setTakeover = useCallback(
        (active: boolean) => run(`/whatsapp/conversations/${waId}/takeover`, { active }),
        [run, waId]
    )

    /** Una plantilla aprobada con sus variables puestas: la única forma de escribirle con la ventana cerrada. */
    const sendTemplate = useCallback(
        (payload: WaTemplateSend) => run(`/whatsapp/conversations/${waId}/send-template`, payload),
        [run, waId]
    )

    /** La bienvenida o el seguimiento de anuncio, con el pie y el texto como quedaron en la vista previa. */
    const sendAdFlow = useCallback(
        (step: WaAdFlowStepKey, caption: string, text: string) =>
            run(`/whatsapp/conversations/${waId}/ad-flow`, { step, caption, text }),
        [run, waId]
    )

    /** Registra el comprobante de ella: el mes queda «en revisión» y en el chat sale la nota. */
    const registerPayment = useCallback(
        async (payload: WaPaymentRegister): Promise<boolean> => {
            const done = await run(`/whatsapp/conversations/${waId}/payments`, payload)
            if (done && waId) {
                queryClient.invalidateQueries({ queryKey: WA_KEYS.client(waId) })
                queryClient.invalidateQueries({ queryKey: WA_KEYS.paymentProposal(waId) })
            }
            return done
        },
        [run, waId, queryClient]
    )

    return { sendText, sendFile, setTakeover, sendTemplate, sendAdFlow, registerPayment, sending: busy }
}

export function useWaTicketActions() {
    const queryClient = useQueryClient()
    const [busy, setBusy] = useState(false)
    const { request } = useRequestQuery({ onError: showServerError })

    // `notify: false` lo cierra sin el «ya quedó resuelto» que el bot le manda a la clienta (David, 24-nov-2026)
    const setStatus = useCallback(
        async (id: string, status: WaTicketStatus, notify?: boolean) => {
            setBusy(true)
            try {
                await request("POST", `/whatsapp/tickets/${id}/status`, notify === undefined ? { status } : { status, notify })
                queryClient.invalidateQueries({ queryKey: ["wa", "tickets"] })
                queryClient.invalidateQueries({ queryKey: WA_KEYS.stats })
            } catch {
                // onError ya avisó; no dejamos la promesa sin manejar.
            } finally {
                setBusy(false)
            }
        },
        [request, queryClient]
    )

    return { setStatus, updating: busy }
}
