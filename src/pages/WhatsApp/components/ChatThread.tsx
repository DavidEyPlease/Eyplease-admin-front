import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react"
import { BotIcon, CircleAlertIcon, CircleCheckIcon, FileTextIcon, HandHeartIcon, LockIcon, MegaphoneIcon, PaperclipIcon, ReceiptTextIcon, SendIcon, UserRoundIcon, XIcon } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/uishadcn/ui/button"
import { Textarea } from "@/uishadcn/ui/textarea"
import Spinner from "@/components/common/Spinner"
import MediaBubble from "./MediaBubble"
import ReplyQuote from "./ReplyQuote"
import TemplatePicker from "./TemplatePicker"
import DeliveryTicks from "./DeliveryTicks"
import QuickReplies from "./QuickReplies"
import RegisterPaymentDialog from "./RegisterPaymentDialog"
import AdFlowDialog from "./AdFlowDialog"
import { cn } from "@/lib/utils"
import { WaAdFlowStepKey, WaConversation, WaDelivery, WaMessage, WaPanelNote, WaPaymentRegister, WaTemplateSend, WaUnmatchedFailure } from "@/interfaces/whatsapp"

import { useNow } from "../useWhatsApp"
import { clockTime, relativeTime, WINDOW_CLOSED_CODE, windowState } from "../whatsapp.utils"

interface Props {
    conversation: WaConversation | undefined
    loading: boolean
    sending: boolean
    /** En movil el nombre ya va en la barra de navegacion: no lo repetimos. */
    compact?: boolean
    /** Devuelve true si el mensaje salio; si no, conservamos el borrador. */
    onSend: (text: string) => Promise<boolean>
    /** Un archivo con el texto escrito como pie. Igual: true si salio. */
    onSendFile?: (file: File, caption: string) => Promise<boolean>
    onTakeover: (active: boolean) => Promise<boolean>
    /**
     * Si el bot contesta solo (de los contadores). false = apagado: nadie contesta solo y enviar no
     * toma el chat. null/undefined = no se supo, y se muestra como siempre.
     */
    botAnswers?: boolean | null
    /** Mandar una plantilla aprobada (con la ventana de 24 h cerrada es lo único que sale). true si salió. */
    onSendTemplate?: (payload: WaTemplateSend) => Promise<boolean>
    /** La bienvenida o el seguimiento de anuncio, con un clic (después de ver la vista previa). true si salió. */
    onSendAdFlow?: (step: WaAdFlowStepKey, caption: string, text: string) => Promise<boolean>
    /** Registrar el comprobante que mandó ella en este chat. true si quedó. */
    onRegisterPayment?: (payload: WaPaymentRegister) => Promise<boolean>
}

/* Lo que WhatsApp acepta y su tope en MB (la API vuelve a revisarlo). Fuera quedan los que Meta rechaza
   aunque el teléfono los deje elegir: videos .mov del iPhone, fotos .heic o .webp. */
const FILE_LIMITS: Record<string, number> = {
    jpg: 5, jpeg: 5, png: 5,
    mp4: 16, "3gp": 16,
    mp3: 16, m4a: 16, aac: 16, ogg: 16, amr: 16,
    pdf: 25, txt: 25, doc: 25, docx: 25, xls: 25, xlsx: 25, ppt: 25, pptx: 25,
}
const FILE_ACCEPT = Object.keys(FILE_LIMITS).map((ext) => `.${ext}`).join(",")

const sizeLabel = (bytes: number) =>
    bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`

/** El motivo si WhatsApp no lo va a aceptar; null si se puede mandar. */
function fileProblem(file: File): string | null {
    const ext = file.name.split(".").pop()?.toLowerCase() ?? ""
    const maxMb = FILE_LIMITS[ext]
    if (!maxMb) {
        return ext === "mov"
            ? "WhatsApp no acepta videos .mov (los del iPhone). Conviértelo a MP4."
            : "WhatsApp no acepta ese tipo de archivo. Manda fotos JPG o PNG, videos MP4, audios o documentos PDF, Word, Excel, PowerPoint o texto."
    }
    if (file.size > maxMb * 1024 * 1024) return `El archivo pesa ${sizeLabel(file.size)} y WhatsApp acepta hasta ${maxMb} MB para este tipo.`
    return null
}

/** Cómo está el chat, en una etiqueta: quién lo atiende y qué pasa al enviar. */
function takeoverState(taken: boolean, botAnswers: boolean | null | undefined) {
    const botOff = botAnswers === false
    if (taken) {
        return {
            label: "Chat tomado",
            tone: "bg-amber-100 dark:bg-amber-400/15 text-amber-700 dark:text-amber-300",
            hint: botOff
                ? "Lo atienden ustedes. Si se prende el bot, no contestará aquí hasta que lo suelten."
                : "El bot no contesta este chat hasta que lo suelten.",
            action: botOff ? "Soltar el chat" : "Devolver al bot",
        }
    }
    if (botOff) {
        return {
            label: "Bot apagado",
            tone: "bg-slate-100 dark:bg-slate-400/15 text-slate-600 dark:text-slate-300",
            hint: "El bot está apagado: nadie contesta solo. Enviar desde aquí no toma el chat.",
            action: "Tomar el chat",
        }
    }
    return {
        label: "Bot activo",
        tone: "bg-violet-100 dark:bg-violet-400/15 text-violet-700 dark:text-violet-300",
        hint: "El bot contesta este chat. Enviar desde aquí lo toma.",
        action: "Tomar el chat",
    }
}

/**
 * Lo que va en el hilo: los mensajes y, en su hora, los avisos de mensajes que no llegaron y no quedaron en el chat y las
 * notas del panel («Comprobante registrado — noviembre, en revisión»).
 */
type ThreadItem =
    | { kind: "msg"; msg: WaMessage; index: number }
    | { kind: "note"; failure: WaUnmatchedFailure }
    | { kind: "panel"; note: WaPanelNote }

const itemAt = (item: ThreadItem) => (item.kind === "msg" ? item.msg.at : item.kind === "note" ? item.failure.at : item.note.at) ?? ""

/** "/admin/media/<archivo>" -> "<archivo>". */
const mediaFile = (url: string | undefined) => url?.split("/").filter(Boolean).pop() ?? ""

/** Lo que se puede registrar como comprobante: una foto o un PDF que mandó ella. */
const isReceiptCandidate = (msg: WaMessage) =>
    msg.role === "user" && !!msg.media && (msg.media.kind === "image" || (msg.media.kind === "document" && /\.pdf$/i.test(msg.media.url)))

/** El color de la etiqueta de la ventana: abierta, su última hora (ámbar) o cerrada. */
function windowTone(open: boolean, ending: boolean) {
    if (!open) return "bg-red-100 dark:bg-red-400/15 text-red-700 dark:text-red-300"
    if (ending) return "bg-amber-100 dark:bg-amber-400/15 text-amber-800 dark:text-amber-200"
    return "bg-emerald-100 dark:bg-emerald-400/15 text-emerald-700 dark:text-emerald-300"
}

/** El detalle de una falla para el globito: cuándo avisó Meta, su código y cómo se supo. */
function failureTitle(delivery: Pick<WaDelivery, "at" | "code" | "title" | "matched_by">) {
    return [
        `Meta avisó a las ${clockTime(delivery.at)}`,
        delivery.code ? `código ${delivery.code}` : null,
        delivery.title ? `«${delivery.title}»` : null,
        delivery.matched_by === "hora" ? "mensaje de antes del 26-nov: se cruzó por la hora del aviso" : null,
    ].filter(Boolean).join(" · ")
}

const AFTER_WINDOW_FAILURE =
    "Ese mensaje no le llegó porque la ventana de 24 h estaba cerrada. Mándale una plantilla aprobada; si contesta, la ventana se abre otra vez."

const ChatThread = ({ conversation, loading, sending, compact = false, onSend, onSendFile, onTakeover, botAnswers, onSendTemplate, onSendAdFlow, onRegisterPayment }: Props) => {
    const [draft, setDraft] = useState("")
    /** El mensaje citado al que se acaba de saltar: se resalta un momento. */
    const [flashIndex, setFlashIndex] = useState<number | null>(null)
    const [file, setFile] = useState<File | null>(null)
    /** El selector de plantillas, y por qué se abrió (la ventana cerrada, un mensaje que no llegó). */
    const [picker, setPicker] = useState<{ open: boolean; context?: string }>({ open: false })
    // La cuenta regresiva de la ventana avanza sola (la conversación se refresca cada 15 s, pero el reloj no espera).
    const now = useNow(30_000)
    const fileInputRef = useRef<HTMLInputElement>(null)
    const draftRef = useRef<HTMLTextAreaElement>(null)
    /** El comprobante que se está registrando (abre el formulario) y el paso de anuncio que se va a mandar. */
    const [receipt, setReceipt] = useState<WaMessage | null>(null)
    const [adStep, setAdStep] = useState<WaAdFlowStepKey | null>(null)
    const bottomRef = useRef<HTMLDivElement>(null)
    /** El hilo con scroll: en la página hay dos hilos (escritorio y móvil, uno escondido), así que se busca dentro de éste. */
    const threadRef = useRef<HTMLDivElement>(null)

    // El archivo elegido es de ESA conversación: al cambiar de chat se suelta (el borrador de texto ya se quedaba).
    useEffect(() => {
        setFile(null)
        setPicker({ open: false })
        setReceipt(null)
        setAdStep(null)
    }, [conversation?.wa_id])

    const history = useMemo(() => conversation?.history ?? [], [conversation])

    // Los avisos de fallas sueltas van en su lugar por hora, entre los mensajes.
    const timeline = useMemo(() => {
        const items: ThreadItem[] = history.map((msg, index) => ({ kind: "msg", msg, index }))
        const extras: ThreadItem[] = [
            ...(conversation?.delivery_unmatched ?? []).map((failure): ThreadItem => ({ kind: "note", failure })),
            ...(conversation?.panel_notes ?? []).map((note): ThreadItem => ({ kind: "panel", note })),
        ]
        for (const extra of extras) {
            let pos = items.length
            while (pos > 0 && itemAt(items[pos - 1]) > itemAt(extra)) pos--
            items.splice(pos, 0, extra)
        }
        return items
    }, [history, conversation?.delivery_unmatched, conversation?.panel_notes])

    /** Los comprobantes que ya se registraron desde aquí (por su archivo), para no ofrecer registrarlos otra vez. */
    const registeredFiles = useMemo(
        () => new Map((conversation?.panel_notes ?? []).filter((n) => n.file).map((n) => [n.file as string, n])),
        [conversation?.panel_notes]
    )
    /** «Registrar pago» sólo en el chat de una clienta identificada. */
    const canRegister = !!onRegisterPayment && !!conversation?.identity?.found

    /** Una respuesta rápida al cuadro: si ya había algo escrito, se agrega abajo (nunca se borra lo escrito). */
    const pickQuickReply = (text: string) => {
        setDraft((prev) => (prev.trim() ? `${prev.trimEnd()}\n\n${text}` : text))
        requestAnimationFrame(() => draftRef.current?.focus())
    }

    const win = windowState(conversation?.service_window, now)
    /** Con la ventana cerrada no sale texto libre ni archivos: sólo una plantilla. */
    const locked = !!win && !win.open
    const openPicker = (context?: string) => setPicker({ open: true, context })
    /** Llegó por un anuncio: los botones de bienvenida y seguimiento (con la ventana cerrada no sale nada libre). */
    const adFlow = conversation?.ad_flow
    const showAdStrip = !!onSendAdFlow && !!adFlow?.from_ad && !locked && (adFlow.welcome_available || adFlow.follow_up_available)

    // Dónde está cada mensaje por su id de WhatsApp, para saltar al que citó la clienta.
    const indexByWamid = useMemo(() => {
        const map = new Map<string, number>()
        history.forEach((msg, i) => {
            if (msg.wamid) map.set(msg.wamid, i)
            msg.wamids?.forEach((id) => map.set(id, i))
        })
        return map
    }, [history])

    useEffect(() => {
        if (flashIndex === null) return
        const timer = setTimeout(() => setFlashIndex(null), 1600)
        return () => clearTimeout(timer)
    }, [flashIndex])

    const jumpTo = useCallback((index: number) => {
        threadRef.current?.querySelector(`[data-wa-msg="${index}"]`)?.scrollIntoView({ block: "center", behavior: "smooth" })
        setFlashIndex(index)
    }, [])

    const scrollToBottom = useCallback(() => {
        bottomRef.current?.scrollIntoView({ block: "end" })
    }, [])

    useEffect(() => {
        scrollToBottom()
    }, [history.length, conversation?.wa_id, scrollToBottom])

    if (!conversation && !loading) {
        return (
            <div className="flex h-full items-center justify-center rounded-xl border border-border bg-card">
                <p className="px-6 text-center text-sm text-muted-foreground">
                    Elige una conversación para ver el hilo.
                </p>
            </div>
        )
    }

    const handleSubmit = async (e: FormEvent) => {
        e.preventDefault()
        const text = draft.trim()
        if (sending || locked) return
        // Con archivo, lo escrito viaja como su pie (puede ir vacío)
        if (file && onSendFile) {
            const sent = await onSendFile(file, text)
            if (sent) {
                setFile(null)
                setDraft("")
            }
            return
        }
        if (!text) return
        // Si el envio falla (bot caido, fuera de la ventana de 24 h) NO borramos
        // el borrador: perder lo que la persona escribio es lo peor que podemos
        // hacer justo cuando algo ya salio mal.
        const sent = await onSend(text)
        if (sent) setDraft("")
    }

    const pickFile = (picked: File | undefined) => {
        if (!picked) return
        const problem = fileProblem(picked)
        if (problem) {
            toast.error(problem)
            return
        }
        setFile(picked)
    }

    const name =
        conversation?.name || conversation?.wa_id

    const state = takeoverState(!!conversation?.human_took_over, botAnswers)

    return (
        <div className="flex h-full min-h-0 flex-col rounded-xl border border-border bg-card">
            <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3">
                {!compact && (
                    <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-foreground">{name}</p>
                        <p className="truncate text-xs text-muted-foreground">{conversation?.wa_id}</p>
                    </div>
                )}
                <div className="flex flex-wrap items-center gap-2">
                    {win && (
                        <span title={win.hint} className={cn("rounded-full px-2.5 py-1 text-[11px] font-medium", windowTone(win.open, win.ending))}>
                            {win.label}
                        </span>
                    )}
                    <span title={state.hint} className={cn("rounded-full px-2.5 py-1 text-[11px] font-medium", state.tone)}>
                        {state.label}
                    </span>
                    <button
                        type="button"
                        disabled={sending}
                        title={state.hint}
                        onClick={() => onTakeover(!conversation?.human_took_over)}
                        className="rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-medium text-muted-foreground transition hover:bg-muted/40 disabled:opacity-50"
                    >
                        {state.action}
                    </button>
                </div>
            </header>

            <div ref={threadRef} className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-4">
                {loading && !history.length ? (
                    <div className="flex justify-center py-10">
                        <Spinner />
                    </div>
                ) : !history.length ? (
                    <p className="py-10 text-center text-sm text-muted-foreground">Sin mensajes todavía.</p>
                ) : (
                    timeline.map((item) => {
                        if (item.kind === "note") {
                            const f = item.failure
                            return (
                                <div key={`falla-${f.at}`} className="flex justify-center">
                                    <div
                                        title={failureTitle(f)}
                                        className="max-w-[90%] rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-center text-xs text-red-700 dark:border-red-400/30 dark:bg-red-400/10 dark:text-red-300"
                                    >
                                        <p className="flex items-center justify-center gap-1 font-semibold">
                                            <CircleAlertIcon className="size-3.5 shrink-0" />
                                            {clockTime(f.at)} · No le llegó un mensaje que salió por fuera de este chat
                                        </p>
                                        <p className="mt-0.5">{f.reason}</p>
                                        {f.code === WINDOW_CLOSED_CODE && onSendTemplate && (
                                            <button type="button" onClick={() => openPicker(AFTER_WINDOW_FAILURE)} className="mt-1.5 rounded-md border border-red-300 px-2 py-0.5 font-medium transition hover:bg-red-100 dark:border-red-400/40 dark:hover:bg-red-400/15">
                                                Mandar plantilla
                                            </button>
                                        )}
                                    </div>
                                </div>
                            )
                        }
                        if (item.kind === "panel") {
                            const n = item.note
                            return (
                                <div key={`panel-${n.at}`} className="flex justify-center">
                                    <p className="flex max-w-[90%] items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-center text-xs text-emerald-800 dark:border-emerald-400/30 dark:bg-emerald-400/10 dark:text-emerald-200">
                                        <CircleCheckIcon className="size-3.5 shrink-0" />
                                        <span>
                                            <span className="font-semibold">{n.text}</span>
                                            <span className="opacity-75"> · {clockTime(n.at)} · sólo lo ve el equipo</span>
                                        </span>
                                    </p>
                                </div>
                            )
                        }
                        const { msg, index: i } = item
                        const mine = msg.role === "assistant"
                        const quoted = msg.replyTo ? indexByWamid.get(msg.replyTo.wamid) : undefined
                        const delivery = mine ? msg.delivery : undefined
                        const failed = delivery?.status === "failed"
                        const auto = !mine && !!msg.autoReply
                        const registered = msg.media ? registeredFiles.get(mediaFile(msg.media.url)) : undefined
                        return (
                            <div key={`${msg.at}-${i}`} data-wa-msg={i} className={cn("flex flex-col", mine ? "items-end" : "items-start")}>
                                <div
                                    className={cn(
                                        "max-w-[80%] rounded-2xl px-3.5 py-2.5 text-sm break-words transition-shadow",
                                        mine
                                            ? "rounded-br-sm bg-violet-600 text-white"
                                            : auto
                                              ? "rounded-bl-sm border border-dashed border-border bg-muted/40 text-muted-foreground"
                                              : "rounded-bl-sm bg-muted text-foreground",
                                        flashIndex === i
                                            ? "ring-2 ring-amber-400 ring-offset-2 ring-offset-card"
                                            : failed && "ring-2 ring-red-500 ring-offset-2 ring-offset-card"
                                    )}
                                >
                                    {auto && (
                                        <span
                                            title="Su WhatsApp Business contestó solo: no espera respuesta ni avisa al teléfono (sí abre la ventana de 24 h)."
                                            className="mb-1 flex items-center gap-1 text-[10px] font-medium uppercase tracking-wide"
                                        >
                                            <BotIcon className="size-3" />
                                            Respuesta automática
                                        </span>
                                    )}
                                    {(msg.welcome || msg.followUp) && (
                                        <span className="mb-1 flex items-center gap-1 text-[10px] font-medium uppercase tracking-wide text-violet-200">
                                            <HandHeartIcon className="size-3" />
                                            {msg.welcome ? "Bienvenida de anuncio" : "Seguimiento de anuncio"}
                                        </span>
                                    )}
                                    {msg.template && (
                                        <span className="mb-1 flex items-center gap-1 text-[10px] font-medium uppercase tracking-wide text-violet-200">
                                            <MegaphoneIcon className="size-3" />
                                            Plantilla · <span className="normal-case tracking-normal">{msg.template.name}</span>
                                        </span>
                                    )}
                                    {msg.replyTo && (
                                        <ReplyQuote
                                            quote={msg.replyTo}
                                            onJump={quoted !== undefined && msg.replyTo.at ? () => jumpTo(quoted) : undefined}
                                        />
                                    )}
                                    {msg.media && (
                                        <div className={cn(msg.content && "mb-2")}>
                                            <MediaBubble media={msg.media} mine={mine} onLoaded={scrollToBottom} />
                                        </div>
                                    )}
                                    {msg.content && <span className="whitespace-pre-wrap">{msg.content}</span>}
                                    <span
                                        className={cn(
                                            "mt-1 flex items-center gap-1 text-[10px]",
                                            mine ? "justify-end text-violet-200" : "text-muted-foreground"
                                        )}
                                    >
                                        {mine && (msg.manual ? <UserRoundIcon className="size-3" /> : <BotIcon className="size-3" />)}
                                        {clockTime(msg.at)}
                                        {failed && <CircleAlertIcon className="size-3.5 text-white" aria-label="No se entregó" />}
                                        {mine && <DeliveryTicks delivery={delivery} hasWamid={!!(msg.wamid || msg.wamids?.length)} sentAt={msg.at} />}
                                    </span>
                                </div>
                                {canRegister && isReceiptCandidate(msg) && (
                                    registered ? (
                                        <span
                                            title={`${registered.text} · ${clockTime(registered.at)}`}
                                            className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-300"
                                        >
                                            <CircleCheckIcon className="size-3.5" />
                                            Pago registrado
                                        </span>
                                    ) : (
                                        <button
                                            type="button"
                                            onClick={() => setReceipt(msg)}
                                            disabled={sending}
                                            className="mt-1 inline-flex items-center gap-1 rounded-md border border-border bg-card px-2 py-0.5 text-[11px] font-medium text-foreground transition hover:bg-muted disabled:opacity-50"
                                        >
                                            <ReceiptTextIcon className="size-3.5 text-violet-600 dark:text-violet-300" />
                                            Registrar pago
                                        </button>
                                    )
                                )}
                                {failed && delivery && (
                                    <div
                                        title={failureTitle(delivery)}
                                        className="mt-1.5 flex max-w-[80%] flex-wrap items-center justify-end gap-x-2 gap-y-1 text-right text-[11px] font-medium text-red-600 dark:text-red-400"
                                    >
                                        <span>
                                            <CircleAlertIcon className="mr-1 inline size-3.5 align-[-3px]" />
                                            No se entregó: {delivery.reason ?? "Meta avisó que no llegó"}
                                        </span>
                                        {delivery.code === WINDOW_CLOSED_CODE && onSendTemplate && (
                                            <button type="button" onClick={() => openPicker(AFTER_WINDOW_FAILURE)} className="rounded-md border border-red-300 px-2 py-0.5 transition hover:bg-red-50 dark:border-red-400/40 dark:hover:bg-red-400/10">
                                                Mandar plantilla
                                            </button>
                                        )}
                                    </div>
                                )}
                            </div>
                        )
                    })
                )}
                <div ref={bottomRef} />
            </div>

            {locked && win ? (
                /* Ventana cerrada: no se puede mandar texto libre ni archivos (el bot también lo rechaza). */
                <div className="border-t border-border p-3">
                    <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-800 dark:border-red-400/30 dark:bg-red-400/10 dark:text-red-200">
                        <LockIcon className="size-4 shrink-0" />
                        {/* En el teléfono va sólo la primera frase (el detalle está en la etiqueta de arriba): cabe en una línea con el botón */}
                        <p className="min-w-0 flex-1" title={win.hint}>
                            <span className="font-semibold sm:hidden">Ventana cerrada</span>
                            <span className="hidden sm:inline"><span className="font-semibold">La ventana de 24 h está cerrada.</span> {win.hint}</span>
                        </p>
                        {onSendTemplate && (
                            <Button type="button" onClick={() => openPicker()} disabled={sending} className="shrink-0">
                                <MegaphoneIcon className="size-4" />
                                Elegir plantilla
                            </Button>
                        )}
                    </div>
                </div>
            ) : (
            <form onSubmit={handleSubmit} className="border-t border-border p-3">
                {showAdStrip && adFlow && (
                    /* Llegó por un anuncio: la bienvenida o su único seguimiento, con un clic (se ve antes de mandarlo). */
                    <div className="mb-2 flex flex-wrap items-center gap-2 rounded-lg border border-violet-200 bg-violet-50/70 px-3 py-2 text-xs text-violet-900 dark:border-violet-400/30 dark:bg-violet-400/10 dark:text-violet-100">
                        <MegaphoneIcon className="size-4 shrink-0" />
                        {/* En el teléfono el aviso va arriba y los botones abajo: lado a lado no cabían */}
                        <span className="min-w-0 flex-1 max-sm:basis-[calc(100%-1.5rem)]">
                            {adFlow.welcome_available
                                ? "Llegó por un anuncio y todavía no tiene su bienvenida."
                                : `Llegó por un anuncio y no contestó${adFlow.hours_since_ours != null ? ` (le escribimos hace ${adFlow.hours_since_ours < 1 ? "menos de 1 h" : `${Math.round(adFlow.hours_since_ours)} h`})` : ""}.`}
                            {adFlow.welcome_sent_at && !adFlow.welcome_available && (
                                <span className="opacity-75"> Bienvenida {relativeTime(adFlow.welcome_sent_at)}.</span>
                            )}
                        </span>
                        {adFlow.welcome_available && (
                            <Button type="button" size="sm" variant="outline" onClick={() => setAdStep("welcome")} disabled={sending} className="h-7 bg-card">
                                <HandHeartIcon className="size-3.5" />
                                Mandar bienvenida
                            </Button>
                        )}
                        {adFlow.follow_up_available && (
                            <Button type="button" size="sm" variant="outline" onClick={() => setAdStep("follow_up")} disabled={sending} className="h-7 bg-card">
                                <MegaphoneIcon className="size-3.5" />
                                Mandar seguimiento
                            </Button>
                        )}
                    </div>
                )}
                {file && (
                    <div className="mb-2 flex items-center gap-2 rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs">
                        <FileTextIcon className="size-4 shrink-0 text-muted-foreground" />
                        <span className="min-w-0 flex-1 truncate font-medium text-foreground">{file.name}</span>
                        <span className="shrink-0 text-muted-foreground">{sizeLabel(file.size)}</span>
                        <button
                            type="button"
                            onClick={() => setFile(null)}
                            disabled={sending}
                            title="Quitar archivo"
                            className="flex size-6 shrink-0 items-center justify-center rounded-md text-muted-foreground transition hover:bg-foreground/[.07] hover:text-foreground disabled:opacity-50"
                        >
                            <XIcon className="size-3.5" />
                        </button>
                    </div>
                )}
                <div className="flex items-end gap-2">
                    <QuickReplies waId={conversation?.wa_id ?? null} disabled={sending} onPick={pickQuickReply} />
                    {onSendFile && (
                        <>
                            <input
                                ref={fileInputRef}
                                type="file"
                                accept={FILE_ACCEPT}
                                className="hidden"
                                onChange={(e) => {
                                    pickFile(e.target.files?.[0])
                                    // Para poder volver a elegir el mismo archivo después de quitarlo
                                    e.target.value = ""
                                }}
                            />
                            <Button
                                type="button"
                                variant="outline"
                                disabled={sending}
                                onClick={() => fileInputRef.current?.click()}
                                title="Adjuntar archivo (PDF, foto, video, audio, Word, Excel…)"
                                className="shrink-0"
                            >
                                <PaperclipIcon className="size-4" />
                            </Button>
                        </>
                    )}
                    <Textarea
                        ref={draftRef}
                        value={draft}
                        onChange={(e) => setDraft(e.target.value)}
                        onKeyDown={(e) => {
                            // En movil Enter debe saltar linea: enviar con el
                            // teclado tactil es justo lo que no quieres.
                            if (compact) return
                            if (e.key === "Enter" && !e.shiftKey) {
                                e.preventDefault()
                                void handleSubmit(e)
                            }
                        }}
                        rows={2}
                        placeholder={
                            file
                                ? "Agrega un mensaje para acompañar el archivo (opcional)…"
                                : compact ? "Escribe un mensaje…" : "Escribe un mensaje… (Enter envía, Shift+Enter salta línea)"
                        }
                        className="min-h-[44px] resize-none text-base sm:text-sm"
                    />
                    <Button type="submit" disabled={(!draft.trim() && !file) || sending} className="shrink-0">
                        {sending ? <Spinner /> : <SendIcon className="size-4" />}
                    </Button>
                </div>
            </form>
            )}

            {onRegisterPayment && (
                <RegisterPaymentDialog
                    waId={conversation?.wa_id ?? null}
                    message={receipt}
                    onClose={() => setReceipt(null)}
                    sending={sending}
                    onSubmit={onRegisterPayment}
                />
            )}

            {onSendAdFlow && (
                <AdFlowDialog
                    waId={conversation?.wa_id ?? null}
                    step={adStep}
                    onClose={() => setAdStep(null)}
                    sending={sending}
                    onSend={onSendAdFlow}
                />
            )}

            {onSendTemplate && (
                <TemplatePicker
                    open={picker.open}
                    onOpenChange={(open) => setPicker((prev) => ({ ...prev, open }))}
                    clientName={conversation?.name}
                    sending={sending}
                    onSend={onSendTemplate}
                    context={picker.context}
                />
            )}
        </div>
    )
}

export default ChatThread
