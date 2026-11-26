/** Utilidades de formato del modulo de WhatsApp. */

import { WaConversationSummary, WaServiceWindow } from "@/interfaces/whatsapp"

/**
 * Si el chat es de una clienta. Manda `is_client`, que calcula la API; el respaldo
 * repite su regla por si la API todavía no lo trae.
 */
export function isClientConversation(conv: Pick<WaConversationSummary, "is_client" | "identity" | "stage">): boolean {
    return conv.is_client ?? (conv.identity?.isClient === true || conv.stage === "cliente")
}

/**
 * "hace 5 min", "ayer", "12 sep".
 *
 * Las fechas del bot son ISO-8601 en texto; si viniera algo no parseable
 * devolvemos cadena vacia en lugar de "Invalid Date".
 */
export function relativeTime(iso: string | null | undefined): string {
    if (!iso) return ""

    const ts = Date.parse(iso)
    if (Number.isNaN(ts)) return ""

    const diffMs = Date.now() - ts
    const minutes = Math.floor(diffMs / 60_000)

    if (minutes < 1) return "ahora"
    if (minutes < 60) return `hace ${minutes} min`

    const hours = Math.floor(minutes / 60)
    if (hours < 24) return `hace ${hours} h`

    const days = Math.floor(hours / 24)
    if (days === 1) return "ayer"
    if (days < 7) return `hace ${days} d`

    return new Date(ts).toLocaleDateString("es-MX", { day: "numeric", month: "short" })
}

/** Hora corta para las burbujas del chat. */
export function clockTime(iso: string | null | undefined): string {
    if (!iso) return ""
    const ts = Date.parse(iso)
    if (Number.isNaN(ts)) return ""
    return new Date(ts).toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit" })
}

/**
 * La ventana de servicio de WhatsApp: fuera de 24 h desde el ultimo mensaje
 * del cliente, Meta solo deja enviar plantillas aprobadas.
 */
const WINDOW_MS = 24 * 60 * 60 * 1000

export function isWithinServiceWindow(lastClientMessageAt: string | null | undefined): boolean {
    if (!lastClientMessageAt) return false
    const ts = Date.parse(lastClientMessageAt)
    if (Number.isNaN(ts)) return false
    return Date.now() - ts < WINDOW_MS
}

/** El código de Meta de «la ventana de 24 h estaba cerrada»: a esa falla le sigue mandar una plantilla. */
export const WINDOW_CLOSED_CODE = 131047

/** La última hora antes de que se cierre la ventana va en ámbar. */
const WINDOW_ENDING_MS = 60 * 60 * 1000

export interface WindowState {
    open: boolean
    /** La última hora: todavía se puede, pero hay que apurarse. */
    ending: boolean
    /** «Ventana abierta · quedan 6 h» / «Ventana cerrada · sólo con plantilla». */
    label: string
    hint: string
}

/** «quedan 6 h», «quedan 1 h 35 min», «quedan 12 min». */
export function timeLeftLabel(ms: number): string {
    const minutes = Math.floor(ms / 60_000)
    if (minutes < 1) return "queda menos de 1 min"
    if (minutes < 60) return `quedan ${minutes} min`
    const hours = Math.floor(minutes / 60)
    if (hours >= 2) return `quedan ${hours} h`
    return `quedan 1 h ${minutes - 60} min`
}

/**
 * Cómo está la ventana de 24 h AHORA, con el reloj del navegador (la API manda la hora de cierre).
 * null si no aplica (Facebook/Instagram, contacto de prueba) o si la API todavía no la manda.
 */
export function windowState(win: WaServiceWindow | undefined, now: number): WindowState | null {
    if (!win || !win.applies) return null
    const closes = win.closes_at ? Date.parse(win.closes_at) : NaN
    const left = Number.isNaN(closes) ? -1 : closes - now
    if (left > 0) {
        return {
            open: true,
            ending: left <= WINDOW_ENDING_MS,
            label: `Ventana abierta · ${timeLeftLabel(left)}`,
            hint: "Se le puede escribir texto libre hasta 24 h después de su último mensaje. Después, sólo con una plantilla aprobada.",
        }
    }
    return {
        open: false,
        ending: false,
        label: "Ventana cerrada · sólo con plantilla",
        hint: win.last_client_at
            ? `Pasaron más de 24 h desde su último mensaje (${relativeTime(win.last_client_at)}): WhatsApp sólo deja escribirle con una plantilla aprobada.`
            : "Ella nunca le ha escrito a este número: WhatsApp sólo deja escribirle con una plantilla aprobada.",
    }
}

/** Las variables {{n}} de una plantilla: cuántas hay que llenar (la más alta). */
export function templateVarCount(body: string, declared = 0): number {
    let max = declared
    for (const match of body.matchAll(/\{\{(\d+)\}\}/g)) max = Math.max(max, Number(match[1]))
    return max
}

/** El cuerpo con sus variables puestas; la que falte se queda como {{n}} (igual que el bot). */
export function fillTemplate(body: string, params: string[]): string {
    return body.replace(/\{\{(\d+)\}\}/g, (whole, n: string) => {
        const value = params[Number(n) - 1]
        return value && value.trim() ? value : whole
    })
}
