import { FileTextIcon, ImageIcon, MegaphoneIcon, MicIcon, VideoIcon } from "lucide-react"

import { cn } from "@/lib/utils"
import { WaMediaKind, WaReplyTo } from "@/interfaces/whatsapp"

import { clockTime } from "../whatsapp.utils"

const KIND: Record<WaMediaKind, { label: string; Icon: typeof ImageIcon }> = {
    image: { label: "Imagen", Icon: ImageIcon },
    video: { label: "Video", Icon: VideoIcon },
    audio: { label: "Nota de voz", Icon: MicIcon },
    document: { label: "Documento", Icon: FileTextIcon },
}

interface Props {
    quote: WaReplyTo
    /** Lleva al mensaje citado dentro del hilo (sólo si está en el historial). */
    onJump?: () => void
}

/**
 * La cita de WhatsApp encima de la burbuja: a qué mensaje respondió la clienta.
 * Pasó con Karla (26-nov-2026): «Me quedo con este» citando una de dos imágenes,
 * y en el panel no se sabía cuál.
 */
const ReplyQuote = ({ quote, onJump }: Props) => {
    const known = !!quote.at
    const who = !known ? "" : quote.role === "user" ? "ella" : quote.manual ? "equipo" : "bot"
    const kind = quote.kind ? KIND[quote.kind] : null
    const Icon = quote.template ? MegaphoneIcon : kind?.Icon
    // Lo que dice el citado; si es un archivo sin pie, se nombra por lo que es.
    const text = quote.excerpt || quote.filename || kind?.label || (quote.template ? `Plantilla ${quote.template}` : "")

    return (
        <button
            type="button"
            onClick={onJump}
            disabled={!onJump}
            title={onJump ? "Ir al mensaje citado" : undefined}
            className={cn(
                "mb-2 block w-full rounded-lg border-l-[3px] border-violet-500 bg-foreground/[.05] px-2.5 py-1.5 text-left text-xs",
                onJump ? "cursor-pointer transition hover:bg-foreground/[.09]" : "cursor-default"
            )}
        >
            <span className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-violet-700 dark:text-violet-300">
                Respondiendo a{who ? ` · ${who}` : ""}
                {known && <span className="font-normal normal-case tracking-normal text-muted-foreground">{clockTime(quote.at)}</span>}
            </span>
            {known ? (
                <span className="mt-0.5 flex items-start gap-1.5 text-foreground/80">
                    {Icon && <Icon className="mt-px size-3.5 shrink-0 text-muted-foreground" />}
                    <span className="line-clamp-2">
                        {kind && quote.excerpt && <span className="font-medium">{kind.label}: </span>}
                        {text}
                    </span>
                </span>
            ) : (
                <span className="mt-0.5 block italic text-muted-foreground">un mensaje anterior que no está en este chat</span>
            )}
        </button>
    )
}

export default ReplyQuote
