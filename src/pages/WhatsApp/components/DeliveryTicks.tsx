import { CheckCheckIcon, CheckIcon } from "lucide-react"

import { Popover, PopoverContent, PopoverTrigger } from "@/uishadcn/ui/popover"
import { cn } from "@/lib/utils"
import { WaDelivery } from "@/interfaces/whatsapp"

import { deliveryLines } from "../whatsapp.utils"

interface Props {
    delivery?: WaDelivery | null
    /** Sin su id de WhatsApp no hay palomitas (los mensajes de antes del 26-nov-2026 y Facebook/Instagram). */
    hasWamid: boolean
    /** Cuándo salió. */
    sentAt?: string
    /** En la burbuja (sobre violeta, se toca para ver las horas) o en la bandeja (sobre blanco, sólo el ícono). */
    tone?: "bubble" | "list"
}

/**
 * Las palomitas de WhatsApp en un mensaje nuestro (David, 26-nov-2026: «la palomita azul para saber si ya leyeron»):
 * ✓ enviado, ✓✓ gris entregado y ✓✓ azul leído. La falla (rojo) la pinta el hilo aparte. Al pasar el mouse o tocarlas,
 * las horas. Meta sólo avisa «leído» si ella tiene prendidas las confirmaciones de lectura.
 */
const DeliveryTicks = ({ delivery, hasWamid, sentAt, tone = "bubble" }: Props) => {
    if (delivery?.status === "failed") return null
    if (!delivery && !hasWamid) return null

    const status = delivery?.status ?? "sent"
    const label = status === "read" ? "Leído" : status === "delivered" ? "Entregado" : "Enviado"
    const lines = deliveryLines(delivery, sentAt)
    const icon =
        status === "sent" ? (
            <CheckIcon className="size-3.5" />
        ) : (
            <CheckCheckIcon
                className={cn(
                    "size-3.5",
                    status === "read" && (tone === "bubble" ? "text-sky-300" : "text-sky-500 dark:text-sky-400")
                )}
            />
        )

    // En la bandeja la fila entera es un botón: aquí sólo va el ícono con su globito al pasar el mouse.
    if (tone === "list") {
        return (
            <span title={lines.join(" · ")} aria-label={label} className="inline-flex shrink-0 align-[-3px] text-muted-foreground">
                {icon}
            </span>
        )
    }

    return (
        <Popover>
            <PopoverTrigger asChild>
                <button
                    type="button"
                    title={lines.join(" · ")}
                    aria-label={`${label}: ver las horas`}
                    className="-m-1 inline-flex rounded p-1 transition hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
                >
                    {icon}
                </button>
            </PopoverTrigger>
            <PopoverContent side="top" align="end" className="w-auto min-w-44 px-3 py-2 text-xs">
                <p className="mb-1 font-semibold text-foreground">{label}</p>
                <ul className="space-y-0.5 text-muted-foreground">
                    {lines.map((line) => (
                        <li key={line}>{line}</li>
                    ))}
                </ul>
                {status !== "read" && (
                    <p className="mt-1.5 max-w-56 text-[11px] text-muted-foreground/80">
                        Si tiene apagadas las confirmaciones de lectura, nunca sale en azul.
                    </p>
                )}
            </PopoverContent>
        </Popover>
    )
}

export default DeliveryTicks
