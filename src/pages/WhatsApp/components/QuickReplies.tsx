import { useMemo, useState } from "react"
import { ZapIcon } from "lucide-react"

import { Button } from "@/uishadcn/ui/button"
import { Popover, PopoverContent, PopoverTrigger } from "@/uishadcn/ui/popover"
import Spinner from "@/components/common/Spinner"
import { WaQuickReply } from "@/interfaces/whatsapp"

import { useWaQuickReplies } from "../useWhatsApp"

interface Props {
    waId: string | null
    disabled?: boolean
    /** El texto elegido, con su saludo y su nombre ya puestos: va al cuadro para revisarlo antes de mandar. */
    onPick: (text: string) => void
}

/**
 * Las respuestas que más se mandan (la liga del registro, las de la app, los datos de transferencia…), con un clic al
 * cuadro de texto. Los textos viven en la API (config/whatsapp_panel.php), no aquí: se piden al abrir el menú, con el
 * saludo de la hora y su nombre ya puestos. Nada se manda solo.
 */
const QuickReplies = ({ waId, disabled, onPick }: Props) => {
    const [open, setOpen] = useState(false)
    const { response, loading, error } = useWaQuickReplies(waId, open)

    const groups = useMemo(() => {
        const map = new Map<string, WaQuickReply[]>()
        for (const item of response?.items ?? []) map.set(item.group, [...(map.get(item.group) ?? []), item])
        return [...map.entries()]
    }, [response])

    return (
        <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
                <Button type="button" variant="outline" disabled={disabled} title="Respuestas rápidas" className="shrink-0">
                    <ZapIcon className="size-4" />
                </Button>
            </PopoverTrigger>
            <PopoverContent side="top" align="start" className="w-[min(22rem,calc(100vw-2rem))] p-0">
                <div className="border-b border-border px-3 py-2">
                    <p className="text-sm font-semibold text-foreground">Respuestas rápidas</p>
                    <p className="text-[11px] text-muted-foreground">
                        {response
                            ? `Van al cuadro de texto para que la revises. ${response.trato === "tu" ? "De tú" : "De usted"}, con «${response.greeting}».`
                            : "Van al cuadro de texto para que la revises antes de mandarla."}
                    </p>
                </div>
                <div className="max-h-[min(24rem,60dvh)] overflow-y-auto p-1.5">
                    {loading && !response ? (
                        <div className="flex justify-center py-6">
                            <Spinner />
                        </div>
                    ) : error ? (
                        <p className="px-2 py-4 text-center text-xs text-red-600 dark:text-red-400">No se pudieron traer las respuestas. Vuelve a intentarlo.</p>
                    ) : (
                        groups.map(([group, items]) => (
                            <div key={group} className="mb-1 last:mb-0">
                                <p className="px-2 pb-0.5 pt-1.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{group}</p>
                                {items.map((item) => (
                                    <button
                                        key={item.key}
                                        type="button"
                                        onClick={() => {
                                            onPick(item.text)
                                            setOpen(false)
                                        }}
                                        className="block w-full rounded-md px-2 py-1.5 text-left transition hover:bg-muted"
                                    >
                                        <span className="block text-sm font-medium text-foreground">{item.label}</span>
                                        <span className="line-clamp-2 text-[11px] text-muted-foreground">
                                            {item.text.split("\n").slice(1).join(" ") || item.text}
                                        </span>
                                    </button>
                                ))}
                            </div>
                        ))
                    )}
                </div>
            </PopoverContent>
        </Popover>
    )
}

export default QuickReplies
