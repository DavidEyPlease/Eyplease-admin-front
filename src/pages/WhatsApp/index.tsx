import { useEffect, useMemo, useRef, useState } from "react"
import { useSearchParams } from "react-router"
import { ArrowLeftIcon } from "lucide-react"

import { useDebouncedCallback } from "@/hooks/useDebouncedCallback"
import { WaInboxGroup, WaInboxMode } from "@/interfaces/whatsapp"

import ConversationList from "./components/ConversationList"
import ChatThread from "./components/ChatThread"
import ClientStrip from "./components/ClientStrip"
import { useWaActions, useWaClientCard, useWaConversation, useWaConversations, useWaStats } from "./useWhatsApp"
import { isClientConversation } from "./whatsapp.utils"

/** La pestaña elegida se recuerda en este navegador. */
const GROUP_KEY = "eyplease-admin:wa-group"

function readGroup(): WaInboxGroup {
    try {
        const saved = localStorage.getItem(GROUP_KEY)
        if (saved === "clients" || saved === "prospects" || saved === "follow_up" || saved === "all") return saved
    } catch {
        // Sin acceso al almacenamiento (navegación privada): se abre en Clientas.
    }
    return "clients"
}

/**
 * Bandeja de WhatsApp.
 *
 * Dos columnas: lista y chat. La ficha de la clienta va arriba, en una línea,
 * en vez de ocupar una tercera columna — el chat es lo que hay que leer, así
 * que se queda con el ancho.
 *
 * En móvil se muestra UNA vista a la vez (lista, o chat con botón de volver):
 * apilarlas deja el chat aplastado, que fue el problema del panel anterior.
 *
 * Las alturas usan dvh y no vh: en iOS Safari la barra de direcciones se
 * encoge al hacer scroll y vh deja el compositor fuera de pantalla.
 */
const WhatsAppInboxPage = () => {
    const [mode, setMode] = useState<WaInboxMode>("all")
    const [group, setGroupState] = useState<WaInboxGroup>(readGroup)
    const setGroup = (next: WaInboxGroup) => {
        setGroupState(next)
        try {
            localStorage.setItem(GROUP_KEY, next)
        } catch {
            // Sólo se pierde el recordatorio de la pestaña.
        }
    }
    const [searchInput, setSearchInput] = useState("")
    const [search, setSearch] = useState("")
    /* Un aviso (la campana, o el del teléfono) trae en `?wa=` de quién es: se abre ese chat */
    const [params] = useSearchParams()
    const linkedWaId = params.get("wa")
    const [selectedWaId, setSelectedWaId] = useState<string | null>(linkedWaId)

    useEffect(() => {
        if (linkedWaId) setSelectedWaId(linkedWaId)
    }, [linkedWaId])

    // Sin debounce cada tecla dispara una consulta a la base del bot.
    const debouncedSearch = useDebouncedCallback((value: string) => setSearch(value), 350)

    const { response: list, loading: listLoading } = useWaConversations(mode, search, group)
    const { response: conversation, loading: threadLoading } = useWaConversation(selectedWaId)
    const { response: clientCard, loading: cardLoading } = useWaClientCard(selectedWaId)
    const { sendText, sendFile, setTakeover, sendTemplate, sendAdFlow, registerPayment, sending } = useWaActions(selectedWaId)
    // Si el bot contesta solo: apagado, enviar no toma el chat y el chat lo dice.
    const { response: stats } = useWaStats()

    const conversations = useMemo(() => list?.items ?? [], [list])

    // Al cambiar de filtro, el chat abierto puede quedar fuera de la lista. El que llegó por un
    // aviso se queda abierto: puede no venir en la página de la lista que está cargada. Sólo al
    // cambiar de filtro: en «Por seguir», mandar el seguimiento la saca de la lista y el chat debe
    // quedarse abierto para ver lo que salió.
    const filterKey = `${group}|${mode}|${search}`
    const lastFilterRef = useRef(filterKey)
    useEffect(() => {
        if (lastFilterRef.current === filterKey || listLoading || !conversations.length) return
        lastFilterRef.current = filterKey
        if (!selectedWaId || selectedWaId === linkedWaId) return
        if (!conversations.some((c) => c.wa_id === selectedWaId)) {
            setSelectedWaId(null)
        }
    }, [conversations, filterKey, listLoading, selectedWaId, linkedWaId])

    // Un aviso puede abrir el chat de una prospecto estando en Clientas (o al revés): se pasa a su pestaña
    // una sola vez, al llegar; después la persona puede cambiar de pestaña con el chat abierto.
    const [routedWaId, setRoutedWaId] = useState<string | null>(null)
    useEffect(() => {
        if (!conversation || !linkedWaId || conversation.wa_id !== linkedWaId || routedWaId === linkedWaId) return
        setRoutedWaId(linkedWaId)
        if (group === "all") return
        const own: WaInboxGroup = isClientConversation(conversation) ? "clients" : "prospects"
        if (own !== group) setGroup(own)
        // eslint-disable-next-line react-hooks/exhaustive-deps -- sólo al llegar un chat por aviso
    }, [conversation, linkedWaId, routedWaId])

    const handleSearchChange = (value: string) => {
        setSearchInput(value)
        debouncedSearch(value)
    }

    const selectedName = conversation?.name || selectedWaId

    const listProps = {
        conversations,
        loading: listLoading,
        group,
        mode,
        search: searchInput,
        followUpCount: stats?.follow_up_due,
        selectedWaId,
        onGroupChange: setGroup,
        onModeChange: setMode,
        onSearchChange: handleSearchChange,
        onSelect: setSelectedWaId,
    }

    const threadProps = {
        conversation,
        loading: threadLoading,
        sending,
        onSend: sendText,
        onSendFile: sendFile,
        onTakeover: setTakeover,
        botAnswers: stats?.bot_answers,
        onSendTemplate: sendTemplate,
        onSendAdFlow: sendAdFlow,
        onRegisterPayment: registerPayment,
    }

    return (
        <div className="flex h-[calc(100dvh-140px)] min-h-0 min-w-0 flex-col gap-3">
            <div className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-2">
                <div className="flex items-center gap-2.5">
                    <span
                        className="h-7 w-1.5 rounded-full"
                        style={{ backgroundImage: "linear-gradient(180deg,#5B47E0,#5DD9D2)" }}
                    />
                    <h1 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">WhatsApp</h1>
                </div>

                {/* La ficha sustituye a los contadores del bot. */}
                {selectedWaId && (
                    <div className="hidden min-w-0 lg:block">
                        <ClientStrip data={clientCard} loading={cardLoading} />
                    </div>
                )}
            </div>

            {/* Escritorio: lista + chat */}
            <div className="hidden min-h-0 flex-1 gap-4 lg:grid lg:grid-cols-[320px_minmax(0,1fr)]">
                <ConversationList {...listProps} />
                <ChatThread {...threadProps} />
            </div>

            {/* Móvil: una vista a la vez */}
            <div className="flex min-h-0 flex-1 flex-col lg:hidden">
                {!selectedWaId ? (
                    <ConversationList {...listProps} />
                ) : (
                    <>
                        <div className="mb-2 flex shrink-0 items-center gap-2">
                            <button
                                type="button"
                                onClick={() => setSelectedWaId(null)}
                                className="flex shrink-0 items-center gap-1.5 rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-medium text-muted-foreground"
                            >
                                <ArrowLeftIcon className="size-3.5" />
                                Chats
                            </button>
                            <p className="min-w-0 flex-1 truncate text-sm font-semibold text-foreground">
                                {selectedName}
                            </p>
                        </div>

                        <div className="mb-2 -mx-1 shrink-0 overflow-x-auto px-1">
                            <ClientStrip data={clientCard} loading={cardLoading} />
                        </div>

                        <div className="min-h-0 flex-1">
                            <ChatThread {...threadProps} compact />
                        </div>
                    </>
                )}
            </div>
        </div>
    )
}

export default WhatsAppInboxPage
