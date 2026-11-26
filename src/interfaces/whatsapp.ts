import { Company } from "@/constants/companies"

/**
 * Tipos del modulo de WhatsApp. Reflejan lo que devuelve
 * /admin/whatsapp/* en la API, que a su vez lee la base del bot.
 */

export type WaChannel = 'whatsapp' | 'facebook' | 'instagram'

export type WaRole = 'user' | 'assistant'

export type WaMediaKind = "image" | "video" | "audio" | "document"

/** Adjunto que mandó la clienta: el bot lo guarda y lo sirve la API. */
export interface WaMedia {
    kind: WaMediaKind
    /** Ruta del bot, "/admin/media/<archivo>". */
    url: string
    /** Nombre original, cuando WhatsApp lo manda (documentos). */
    filename?: string
    /** Pie del archivo. */
    caption?: string
}

/**
 * El mensaje que citó la clienta al contestar (deslizar y «Responder» en WhatsApp).
 * Sin `at`, el citado no está en el historial (chats de antes del 26-nov-2026).
 */
export interface WaReplyTo {
    wamid: string
    /** Quién mandó el citado: ella (`user`) o nosotros (`assistant`). */
    role?: WaRole
    /** Si era nuestro, si lo mandó una persona desde el panel. */
    manual?: boolean
    at?: string
    kind?: WaMediaKind
    filename?: string
    /** Si el citado era una plantilla, cuál. */
    template?: string
    /** El principio de su texto o de su pie. */
    excerpt?: string
}

/** Plantilla de Meta con la que salió un mensaje del equipo (desde el panel o un envío masivo). */
export interface WaMessageTemplate {
    name: string
    language?: string
    category?: string
}

/**
 * Qué avisó Meta de un mensaje nuestro: entregado, leído (las palomitas) o que NO llegó y por qué.
 * Las fallas de antes del 26-nov-2026 las cruza la API con los avisos de Meta (`matched_by`).
 */
export interface WaDelivery {
    status: "delivered" | "read" | "failed"
    /** Cuándo lo avisó Meta. */
    at: string
    /** Sólo en fallas: el código de Meta (131047 = ventana de 24 h cerrada). */
    code?: number
    /** Sólo en fallas: el texto de Meta, en inglés. */
    title?: string
    /** Sólo en fallas: el motivo en español llano, para «No se entregó: …». */
    reason?: string
    /** Cómo se supo de qué mensaje era una falla vieja: por su id o por la hora (±2 min). Sin él, lo marcó el bot. */
    matched_by?: "wamid" | "hora"
}

/** Una falla de Meta de un mensaje que no quedó en el chat (un envío masivo que salió por fuera). */
export interface WaUnmatchedFailure {
    at: string
    code?: number
    title?: string
    reason: string
    wamid?: string
}

/**
 * La ventana de 24 h de WhatsApp: hasta 24 h después del último mensaje de la clienta se le puede escribir
 * texto libre; después, sólo una plantilla aprobada. `applies` es false en Facebook/Instagram y el contacto de prueba.
 */
export interface WaServiceWindow {
    applies: boolean
    last_client_at: string | null
    /** Cuándo se cierra (o se cerró). null si ella nunca escribió. */
    closes_at: string | null
    /** Al momento de la consulta; el panel lleva la cuenta con su reloj. */
    open: boolean
}

export interface WaMessage {
    role: WaRole
    content: string
    at: string
    /** true cuando lo escribio una persona del equipo, no el bot. */
    manual?: boolean
    media?: WaMedia
    /** Id de WhatsApp del mensaje; si el turno junta varios, todos en `wamids`. */
    wamid?: string
    wamids?: string[]
    /** Sólo en mensajes de la clienta: a qué mensaje respondió. */
    replyTo?: WaReplyTo
    /** Sólo en mensajes del equipo: salió como plantilla (el texto ya trae las variables puestas). */
    template?: WaMessageTemplate
    /** Sólo en mensajes nuestros: si se entregó, se leyó o no llegó. */
    delivery?: WaDelivery
}

/** Lo que el bot guarda tras identificar a la clienta contra la API. */
export interface WaIdentity {
    name?: string
    consultantCode?: string
    networkPersonId?: string
    role?: string
    photoUrl?: string | null
    active?: boolean
    isClient?: boolean
    found?: boolean
}

/** Fila del listado: sin el historial completo. */
export interface WaConversationSummary {
    wa_id: string
    channel: WaChannel
    stage: string
    human_took_over: boolean
    profile_name: string | null
    display_name: string | null
    last_message: string | null
    notas_count: number
    identity: WaIdentity | null
    /** Derivados que calcula la API para no repetir la lógica en el front. */
    name: string | null
    account: string | null
    network_person_id: string | null
    created_at: string
    /** Ojo: el bot NO la mueve con cada mensaje. Para «última actividad» usar `last_at`. */
    updated_at: string
    /** Hora del último mensaje del hilo (de cualquiera de los dos lados, sin contar plantillas). Sólo viene en el listado. */
    last_at?: string | null
    /** Es clienta de Eyplease+ (si no, es prospecto). Lo calcula la API. */
    is_client?: boolean
    /** Llegó por un anuncio de Meta. Sólo viene en el listado. */
    from_ad?: boolean
    /** Último mensaje de ELLA. Sólo viene en el listado. */
    last_client_at?: string | null
    /** Un mensaje nuestro no llegó en los últimos 7 días y ella no ha escrito desde entonces (el puntito rojo). */
    last_failure_at?: string | null
}

/** Detalle: incluye el hilo. */
export interface WaConversation extends WaConversationSummary {
    history: WaMessage[]
    /** La ventana de 24 h. Ausente si la API todavía no la manda: entonces no hay candado. */
    service_window?: WaServiceWindow
    /** Fallas recientes de mensajes que no están en el chat: van como aviso en el hilo, por su hora. */
    delivery_unmatched?: WaUnmatchedFailure[]
    notas: unknown[] | null
    qualification: Record<string, unknown> | null
}

/** Veredicto de cobranza en una palabra, para la ficha del chat. */
export type WaPaymentStatus = "al_corriente" | "retraso" | "por_validar"

export interface WaClientPaymentSummary {
    year: number
    status: WaPaymentStatus
    paid_periods: number
    overdue_periods: number
    /** Subió comprobante y espera validación: no es lo mismo que no pagar. */
    in_review_periods: number
    pending_periods: number
    last_payment: {
        period: string
        status: string
        amount: number
        paid_at: string | null
    } | null
}

/** Ficha del cliente: el cruce que antes no existia en el panel. */
export interface WaClientCard {
    id: string
    account: string
    name: string
    email: string
    active: boolean
    photo: string | null
    country_code: string | null
    rank: string | null
    plan: string | null
    /** Su empresa (Mary Kay, Zermat). Opcional porque la API todavía no lo manda; sin él es Mary Kay */
    company?: Company
    payments: WaClientPaymentSummary
}

export interface WaClientCardResponse {
    identified: boolean
    client: WaClientCard | null
    /** Último mensaje DE LA CLIENTA: marca la ventana de 24 h de WhatsApp. */
    last_client_message_at: string | null
}

export type WaTicketStatus = 'abierto' | 'en_proceso' | 'resuelto'

export interface WaTicket {
    id: string
    wa_id: string
    client_name: string | null
    client_role: string | null
    channel: WaChannel
    problem: string
    severity: 'baja' | 'media' | 'alta'
    status: WaTicketStatus
    created_at: string
    updated_at: string
}

export interface WaStats {
    conversations: number
    manual: number
    bot: number
    open_tickets: number
    delivery_failures: number
    /** Si el bot contesta solo. false = apagado: enviar no toma el chat. null/ausente = no se supo. */
    bot_answers?: boolean | null
}

/** Lo que se manda al elegir una plantilla en el chat (el bot la guarda con el texto que vio la clienta). */
export interface WaTemplateSend {
    name: string
    language: string
    params: string[]
    /** El cuerpo con las variables puestas. */
    preview: string
    category?: string
}

/** Tal como las devuelve el bot (que las lee de Meta), no de la base. */
export interface WaTemplate {
    name: string
    status: string
    category: string
    language: string
    body: string
    /** Cuántos {{n}} trae el cuerpo: sin params la plantilla sale incompleta. */
    varCount: number
}

export type WaInboxMode = 'all' | 'bot' | 'manual'

/** Pestaña de la bandeja: clientas y prospectos van aparte para que los anuncios no tapen a las clientas. */
export type WaInboxGroup = 'clients' | 'prospects' | 'all'
