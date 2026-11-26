import { useEffect, useMemo, useState } from "react"
import { CheckIcon, MegaphoneIcon } from "lucide-react"

import { Button } from "@/uishadcn/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/uishadcn/ui/dialog"
import { Input } from "@/uishadcn/ui/input"
import Spinner from "@/components/common/Spinner"
import { cn } from "@/lib/utils"
import { WaTemplate, WaTemplateSend } from "@/interfaces/whatsapp"

import { useWaTemplates } from "../useWhatsApp"
import { fillTemplate, templateVarCount } from "../whatsapp.utils"

const CATEGORY_LABEL: Record<string, string> = {
    MARKETING: "Marketing",
    UTILITY: "Utilidad",
    AUTHENTICATION: "Autenticación",
}

interface Props {
    open: boolean
    onOpenChange: (open: boolean) => void
    /** Para sugerir la primera variable (el saludo). */
    clientName?: string | null
    sending: boolean
    /** true si salió: se cierra el selector. */
    onSend: (payload: WaTemplateSend) => Promise<boolean>
    /** Por qué se abre, en una línea (la ventana cerrada, un mensaje que no llegó). */
    context?: string
}

/**
 * Elegir una plantilla aprobada y mandarla desde el chat, con sus variables.
 *
 * Es la única forma de escribirle a quien no ha escrito en 24 h. Sólo se listan las APROBADAS;
 * el texto de abajo es lo que ella verá (el bot lo guarda así en el chat).
 */
const TemplatePicker = ({ open, onOpenChange, clientName, sending, onSend, context }: Props) => {
    const { response, loading, error } = useWaTemplates(open)
    const approved = useMemo(() => (response ?? []).filter((t) => t.status === "APPROVED"), [response])
    const [selected, setSelected] = useState<WaTemplate | null>(null)
    const [params, setParams] = useState<string[]>([])

    // Al abrir de nuevo se empieza de cero.
    useEffect(() => {
        if (!open) {
            setSelected(null)
            setParams([])
        }
    }, [open])

    const varCount = selected ? templateVarCount(selected.body, selected.varCount) : 0
    const firstName = (clientName ?? "").trim().split(/\s+/)[0] ?? ""

    const choose = (template: WaTemplate) => {
        setSelected(template)
        const count = templateVarCount(template.body, template.varCount)
        // La primera variable casi siempre es el saludo: se sugiere su nombre (se puede cambiar).
        setParams(Array.from({ length: count }, (_, i) => (i === 0 && firstName ? firstName : "")))
    }

    const missing = params.some((value) => !value.trim())
    const preview = selected ? fillTemplate(selected.body, params) : ""

    const send = async () => {
        if (!selected || missing || sending) return
        const sent = await onSend({
            name: selected.name,
            language: selected.language,
            params: params.map((value) => value.trim()),
            preview,
            category: selected.category,
        })
        if (sent) onOpenChange(false)
    }

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
                <DialogHeader>
                    <DialogTitle>Mandar plantilla</DialogTitle>
                    <DialogDescription>
                        {context ?? "WhatsApp sólo deja escribirle con una plantilla aprobada cuando pasan 24 h sin que ella escriba."}
                    </DialogDescription>
                </DialogHeader>

                {loading ? (
                    <div className="flex justify-center py-8">
                        <Spinner />
                    </div>
                ) : error ? (
                    <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-400/30 dark:bg-red-400/10 dark:text-red-300">
                        No se pudieron traer las plantillas de Meta. Vuelve a intentarlo en un momento.
                    </p>
                ) : !approved.length ? (
                    <p className="py-6 text-center text-sm text-muted-foreground">No hay plantillas aprobadas todavía.</p>
                ) : (
                    <ul className="max-h-64 space-y-2 overflow-y-auto pr-1">
                        {approved.map((template) => {
                            const active = selected?.name === template.name && selected.language === template.language
                            return (
                                <li key={`${template.name}-${template.language}`}>
                                    <button
                                        type="button"
                                        onClick={() => choose(template)}
                                        className={cn(
                                            "w-full rounded-lg border px-3 py-2.5 text-left transition",
                                            active
                                                ? "border-violet-400 bg-violet-50 dark:border-violet-400/50 dark:bg-violet-400/10"
                                                : "border-border hover:bg-muted/40"
                                        )}
                                    >
                                        <span className="flex items-center gap-2">
                                            <span className="min-w-0 flex-1 truncate text-sm font-semibold text-foreground">{template.name}</span>
                                            <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                                                {CATEGORY_LABEL[template.category] ?? template.category}
                                            </span>
                                            {active && <CheckIcon className="size-4 shrink-0 text-violet-600 dark:text-violet-300" />}
                                        </span>
                                        <span className="mt-1 line-clamp-2 block text-xs text-muted-foreground">{template.body}</span>
                                    </button>
                                </li>
                            )
                        })}
                    </ul>
                )}

                {selected && (
                    <div className="space-y-3 border-t border-border pt-3">
                        {varCount > 0 && (
                            <div className="grid gap-2 sm:grid-cols-2">
                                {params.map((value, i) => (
                                    <label key={i} className="space-y-1 text-xs font-medium text-muted-foreground">
                                        <span>{`Variable {{${i + 1}}}`}{i === 0 ? " · saludo" : ""}</span>
                                        <Input
                                            value={value}
                                            onChange={(e) => setParams((prev) => prev.map((old, j) => (j === i ? e.target.value : old)))}
                                            placeholder={i === 0 ? "Directora Karla" : `Texto para {{${i + 1}}}`}
                                        />
                                    </label>
                                ))}
                            </div>
                        )}
                        <div>
                            <p className="mb-1 flex items-center gap-1 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                                <MegaphoneIcon className="size-3" />
                                Lo que ella verá
                            </p>
                            <div className="whitespace-pre-wrap rounded-2xl rounded-br-sm bg-violet-600 px-3.5 py-2.5 text-sm text-white">
                                {preview}
                            </div>
                        </div>
                    </div>
                )}

                <DialogFooter>
                    <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={sending}>
                        Cancelar
                    </Button>
                    <Button type="button" onClick={send} disabled={!selected || missing || sending}>
                        {sending ? <Spinner /> : "Mandar plantilla"}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}

export default TemplatePicker
