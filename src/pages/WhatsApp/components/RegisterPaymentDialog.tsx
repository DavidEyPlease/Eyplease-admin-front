import { useEffect, useMemo, useState } from "react"
import { ReceiptTextIcon, TriangleAlertIcon } from "lucide-react"

import { Button } from "@/uishadcn/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/uishadcn/ui/dialog"
import { Input } from "@/uishadcn/ui/input"
import Spinner from "@/components/common/Spinner"
import { WaMessage, WaPaymentRegister } from "@/interfaces/whatsapp"

import MediaBubble from "./MediaBubble"
import { useWaPaymentProposal } from "../useWhatsApp"
import { cdmxInputToUtc, cdmxInputValue, moneyLabel } from "../whatsapp.utils"

interface Props {
    waId: string | null
    /** El mensaje de ella con el comprobante (imagen o PDF). null = cerrado. */
    message: WaMessage | null
    onClose: () => void
    sending: boolean
    /** true si quedó registrado: se cierra. */
    onSubmit: (payload: WaPaymentRegister) => Promise<boolean>
}

const STATUS_LABEL: Record<string, string> = {
    overdue: "vencido",
    partial: "abonado",
    pending: "por pagar",
    in_review: "en revisión",
    sin_cargo: "aún sin cargo",
}

/** "/admin/media/<archivo>" -> "<archivo>". */
const fileOf = (url: string | undefined) => url?.split("/").filter(Boolean).pop() ?? ""

/**
 * Registrar el comprobante que mandó la clienta, desde el mismo chat (David, 26-nov-2026). Propone su cuenta, el mes más
 * viejo que debe (lo dice la cobranza) con su monto y la hora del mensaje como hora del pago; todo se puede cambiar.
 * Guarda como el resto de cobranza: el archivo a S3 y el mes «en revisión» hasta que se valide en Finanzas. Después sale
 * en el chat la nota «Comprobante registrado — noviembre, en revisión».
 */
const RegisterPaymentDialog = ({ waId, message, onClose, sending, onSubmit }: Props) => {
    const open = !!message
    const { response: proposal, loading, error } = useWaPaymentProposal(waId, open)
    const [period, setPeriod] = useState("")
    const [amount, setAmount] = useState("")
    const [paidAt, setPaidAt] = useState("")
    const [reference, setReference] = useState("")

    // Al abrir (o al llegar la propuesta) se llena con lo que propone la API y la hora del mensaje.
    useEffect(() => {
        if (!open) return
        setPaidAt(cdmxInputValue(message?.at))
        setReference("")
    }, [open, message?.at])
    useEffect(() => {
        if (!proposal) return
        setPeriod(proposal.proposed_period ?? "")
        setAmount(proposal.proposed_amount != null ? String(proposal.proposed_amount) : "")
    }, [proposal])

    const option = useMemo(() => proposal?.options.find((o) => o.period === period), [proposal, period])
    const replaces = option?.status === "in_review" && option.has_receipt
    const paidAtUtc = cdmxInputToUtc(paidAt)
    const amountNumber = Number(amount)
    const valid = !!period && amount.trim() !== "" && Number.isFinite(amountNumber) && amountNumber >= 0 && !!paidAtUtc

    const choosePeriod = (value: string) => {
        setPeriod(value)
        const next = proposal?.options.find((o) => o.period === value)
        if (next) setAmount(String(next.amount))
    }

    const submit = async () => {
        if (!message?.media || !valid || sending || !paidAtUtc) return
        const done = await onSubmit({
            file: fileOf(message.media.url),
            period,
            amount: amountNumber,
            paid_at: paidAtUtc,
            ...(reference.trim() ? { reference_number: reference.trim() } : {}),
        })
        if (done) onClose()
    }

    return (
        <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
            <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                        <ReceiptTextIcon className="size-5 text-violet-600 dark:text-violet-300" />
                        Registrar pago
                    </DialogTitle>
                    <DialogDescription>
                        El mes queda «en revisión» hasta que se valide en Finanzas, y en el chat queda la nota. A ella no se le manda nada.
                    </DialogDescription>
                </DialogHeader>

                {loading && !proposal ? (
                    <div className="flex justify-center py-8">
                        <Spinner />
                    </div>
                ) : error || !proposal ? (
                    <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-400/30 dark:bg-red-400/10 dark:text-red-300">
                        No se pudo traer su cobranza. Revisa que el chat esté ligado a su cuenta.
                    </p>
                ) : (
                    <div className="grid gap-4 sm:grid-cols-[8.5rem_minmax(0,1fr)]">
                        {message?.media && (
                            <div className="flex max-h-48 items-start justify-center overflow-hidden rounded-lg border border-border bg-muted/40 p-1.5 [&_img]:max-h-44">
                                <MediaBubble media={message.media} mine={false} />
                            </div>
                        )}
                        <div className="space-y-3">
                            <div>
                                <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Cuenta</p>
                                <p className="text-sm font-semibold text-foreground">{proposal.account} · {proposal.name}</p>
                                {proposal.plan && <p className="text-xs text-muted-foreground">{proposal.plan}</p>}
                            </div>
                            <label className="block space-y-1 text-xs font-medium text-muted-foreground">
                                <span>Mes que paga</span>
                                <select
                                    value={period}
                                    onChange={(e) => choosePeriod(e.target.value)}
                                    className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm text-foreground"
                                >
                                    {proposal.options.map((o) => (
                                        <option key={o.period} value={o.period}>
                                            {o.label} · {moneyLabel(o.amount, proposal.currency)} · {STATUS_LABEL[o.status] ?? o.status}
                                        </option>
                                    ))}
                                </select>
                            </label>
                            <div className="grid grid-cols-2 gap-2">
                                <label className="block space-y-1 text-xs font-medium text-muted-foreground">
                                    <span>Monto ({proposal.currency})</span>
                                    <Input type="number" inputMode="decimal" min={0} step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} />
                                </label>
                                <label className="block space-y-1 text-xs font-medium text-muted-foreground">
                                    <span>Referencia (opcional)</span>
                                    <Input value={reference} maxLength={60} onChange={(e) => setReference(e.target.value)} placeholder="Folio o clave" />
                                </label>
                            </div>
                            <label className="block space-y-1 text-xs font-medium text-muted-foreground">
                                <span>Fecha y hora del pago (hora de CDMX)</span>
                                <Input type="datetime-local" value={paidAt} onChange={(e) => setPaidAt(e.target.value)} />
                                <span className="block text-[11px] font-normal">Por omisión, la del mensaje. Es la que decide en qué mes cuenta el ingreso.</span>
                            </label>
                            {replaces && (
                                <p className="flex gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-2 text-xs text-amber-800 dark:border-amber-400/30 dark:bg-amber-400/10 dark:text-amber-200">
                                    <TriangleAlertIcon className="mt-px size-3.5 shrink-0" />
                                    {proposal.warning && period === proposal.proposed_period
                                        ? proposal.warning
                                        : "Ese mes ya tiene un comprobante en revisión: si lo registras, este lo reemplaza."}
                                </p>
                            )}
                        </div>
                    </div>
                )}

                <DialogFooter>
                    <Button type="button" variant="outline" onClick={onClose} disabled={sending}>
                        Cancelar
                    </Button>
                    <Button type="button" onClick={submit} disabled={!proposal || !valid || sending}>
                        {sending ? <Spinner /> : "Registrar pago"}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}

export default RegisterPaymentDialog
