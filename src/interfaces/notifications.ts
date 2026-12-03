/** Centro de avisos: /admin/notifications/center. */

export type NotificationChannel =
    | "whatsapp"
    | "service_requests"
    | "corrections"
    | "delivery_failures"
    /** Cobros con tarjeta domiciliada que Stripe no pudo hacer (con el porqué). */
    | "card_failures"
    /** Fallas de la plataforma que una clienta le contó al Asistente (ref = su id: abre su ficha). */
    | "assistant_reports"
    /** Pedidos de diseño que pasaron su fecha compromiso sin entrega (ref = el pedido). */
    | "late_designs"
    /** Lo que se detuvo en la operación de las publicaciones: un carril que no corrió, uno sin diseño, un motor parado (ref = el bloque). */
    | "operation"

export interface NotificationItem {
    id: string
    channel: NotificationChannel
    title: string
    detail: string | null
    at: string | null
    /** Cuántos mensajes trae ese aviso (WhatsApp agrupa por conversación). */
    count: number
    /** wa_id, id de tarea o cuenta de la clienta, para abrir el destino. */
    ref: string | null
}

export interface NotificationCenter {
    unread: Record<NotificationChannel, number>
    unread_total: number
    seen_at: Record<NotificationChannel, string | null>
    items: NotificationItem[]
}
