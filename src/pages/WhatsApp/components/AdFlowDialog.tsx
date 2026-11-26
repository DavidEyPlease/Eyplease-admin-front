import { useEffect, useState } from "react"
import { CircleAlertIcon, HandHeartIcon, MegaphoneIcon } from "lucide-react"

import { Button } from "@/uishadcn/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/uishadcn/ui/dialog"
import { Textarea } from "@/uishadcn/ui/textarea"
import Spinner from "@/components/common/Spinner"
import { WaAdFlowStepKey } from "@/interfaces/whatsapp"

import MediaBubble from "./MediaBubble"
import { useWaAdFlow } from "../useWhatsApp"

interface Props {
    waId: string | null
    /** Qué se va a mandar. null = cerrado. */
    step: WaAdFlowStepKey | null
    onClose: () => void
    sending: boolean
    /** true si salió: se cierra. */
    onSend: (step: WaAdFlowStepKey, caption: string, text: string) => Promise<boolean>
}

const AUDIENCE_LABEL = { consultora: "consultora", directora: "Directora", colombia: "Directora de Colombia" } as const

/** Por qué va ese seguimiento (lo decide la guía de los anuncios según dónde se quedó la plática). */
const VARIANT_HINT: Record<string, string> = {
    has_link: "Ya tiene la liga del registro: se le pregunta si se atoró en algún paso.",
    consultora_new: "Todavía no sabe del mes gratis: el mes gratis, $99 sus primeros 3 meses y su logo.",
    consultora_heard: "Ya sabe del mes gratis: sólo lo que no ha oído ($99 sus primeros 3 meses y su logo).",
    consultora_colombia: "Consultora de Colombia: el mes gratis (las promociones de México no aplican allá).",
    directora_video: "No contestó la bienvenida: el video de Sandra Corral y la liga de su mes gratis.",
    directora_piece: "Ya vio el video de Sandra: una pieza que todavía no ha visto.",
    directora_price: "Ya tiene el precio y no escogió: el mes gratis para probarlo antes de pagar.",
    directora_text: "Ya vio todas las piezas de ejemplo: sólo el texto.",
}

/**
 * La bienvenida y el seguimiento de quien llegó por un anuncio, con un clic (David, 26-nov-2026). No sale nada solo: aquí
 * se ve lo que se le mandaría —la imagen de su flujo con su pie y el texto, como dice la guía de los anuncios— y se puede
 * editar antes de mandarlo. El seguimiento va uno solo por persona.
 */
const AdFlowDialog = ({ waId, step, onClose, sending, onSend }: Props) => {
    const open = !!step
    const { response: flow, loading, error } = useWaAdFlow(waId, open)
    const data = step && flow ? flow[step] : undefined
    const [caption, setCaption] = useState("")
    const [text, setText] = useState("")

    useEffect(() => {
        if (!data) return
        setCaption(data.caption)
        setText(data.text)
    }, [data])

    const welcome = step === "welcome"
    const early =
        !welcome && data?.hours_since_ours != null && data.after_hours != null && data.hours_since_ours < data.after_hours
    const nothing = !text.trim() && !data?.visual

    const send = async () => {
        if (!step || !data?.available || sending || nothing) return
        if (await onSend(step, caption.trim(), text.trim())) onClose()
    }

    return (
        <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
            <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-lg">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                        {welcome ? <HandHeartIcon className="size-5 text-violet-600 dark:text-violet-300" /> : <MegaphoneIcon className="size-5 text-violet-600 dark:text-violet-300" />}
                        {welcome ? "Mandar bienvenida" : "Mandar seguimiento"}
                    </DialogTitle>
                    <DialogDescription>
                        {flow?.audience
                            ? `Llegó por ${flow.ad_headline ? `el anuncio «${flow.ad_headline}»` : "un anuncio"} · ${AUDIENCE_LABEL[flow.audience]} · de ${flow.trato === "tu" ? "tú" : "usted"}.`
                            : "Quien llegó por un anuncio."}{" "}
                        {welcome ? "La imagen de su flujo con su saludo y, después, el mes gratis." : "Va uno solo por persona."}
                    </DialogDescription>
                </DialogHeader>

                {loading && !flow ? (
                    <div className="flex justify-center py-8">
                        <Spinner />
                    </div>
                ) : error || !data ? (
                    <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-400/30 dark:bg-red-400/10 dark:text-red-300">
                        No se pudo armar el mensaje. Vuelve a intentarlo en un momento.
                    </p>
                ) : (
                    <div className="space-y-3">
                        {!welcome && data.variant && VARIANT_HINT[data.variant] && (
                            <p className="rounded-lg bg-muted/60 px-3 py-2 text-xs text-muted-foreground">{VARIANT_HINT[data.variant]}</p>
                        )}
                        {!data.available && (
                            <p className="flex gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-400/30 dark:bg-amber-400/10 dark:text-amber-200">
                                <CircleAlertIcon className="mt-px size-3.5 shrink-0" />
                                {data.reason}
                            </p>
                        )}
                        {early && data.available && (
                            <p className="flex gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-400/30 dark:bg-amber-400/10 dark:text-amber-200">
                                <CircleAlertIcon className="mt-px size-3.5 shrink-0" />
                                Le escribimos hace {data.hours_since_ours} h. El seguimiento suele ir después de {data.after_hours} h sin contestar.
                            </p>
                        )}

                        {/* Lo que ella verá: la imagen (o el video) con su pie y, abajo, el texto. */}
                        <div className="space-y-2 rounded-xl bg-muted/50 p-3">
                            {data.visual && (
                                <div className="ml-auto max-w-[85%] rounded-2xl rounded-br-sm bg-violet-600 p-2 text-sm text-white">
                                    <div className="mb-2 overflow-hidden rounded-lg [&_img]:max-h-56 [&_video]:max-h-56">
                                        <MediaBubble media={{ kind: data.visual.kind, url: data.visual.url }} mine />
                                    </div>
                                    <Textarea
                                        value={caption}
                                        onChange={(e) => setCaption(e.target.value)}
                                        rows={4}
                                        aria-label="Pie de la imagen"
                                        className="min-h-[5rem] resize-y border-white/30 bg-white/10 text-sm text-white placeholder:text-violet-200"
                                    />
                                </div>
                            )}
                            <div className="ml-auto max-w-[85%] rounded-2xl rounded-br-sm bg-violet-600 p-2 text-sm text-white">
                                <Textarea
                                    value={text}
                                    onChange={(e) => setText(e.target.value)}
                                    rows={3}
                                    aria-label="Texto del mensaje"
                                    className="min-h-[4rem] resize-y border-white/30 bg-white/10 text-sm text-white placeholder:text-violet-200"
                                />
                            </div>
                        </div>
                        <p className="text-[11px] text-muted-foreground">
                            Puedes cambiar {data.visual ? "el pie y el texto" : "el texto"} antes de mandarlo. Los textos base viven en la API.
                        </p>
                    </div>
                )}

                <DialogFooter>
                    <Button type="button" variant="outline" onClick={onClose} disabled={sending}>
                        Cancelar
                    </Button>
                    <Button type="button" onClick={send} disabled={!data?.available || sending || nothing}>
                        {sending ? <Spinner /> : welcome ? "Mandar bienvenida" : "Mandar seguimiento"}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}

export default AdFlowDialog
