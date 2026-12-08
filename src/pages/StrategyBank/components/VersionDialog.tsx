import { useState } from 'react'
import { AlertTriangleIcon, ChevronLeftIcon, ChevronRightIcon, ExternalLinkIcon, Loader2Icon, PowerIcon, PowerOffIcon } from 'lucide-react'
import { toast } from 'sonner'

import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/uishadcn/ui/dialog'
import {
    AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/uishadcn/ui/alert-dialog'
import { StrategyCountry, StrategyImage, StrategyImageBody } from '@/interfaces/strategyBank'
import {
    COUNTRY_LABEL, KIND_LABEL, ProductOption, STATUS, batchLabel, dateTimeLabel, dayLabel, imageName, isoToLocalInput, localInputToApi, num, sizeLabel, sizeWarning, slotLabel,
} from '../bank.utils'
import { useBankActions } from '../useStrategyBank'
import ProductPicker from './ProductPicker'
import { StatusTag, UsageBars } from './parts'

interface Props {
    image: StrategyImage | null
    /** Las láminas entre las que se puede pasar con las flechas (las del filtro o las del producto) */
    siblings: StrategyImage[]
    options: ProductOption[]
    batches: string[]
    onNavigate: (image: StrategyImage) => void
    onClose: () => void
}

/** Lo que se puede editar, como texto de formulario */
const formOf = (image: StrategyImage) => ({
    product: image.product_key && image.product_name ? { key: image.product_key, name: image.product_name, accounts: 0, versions: 0, skus: image.skus, inStock: true } as ProductOption : null,
    batch: image.batch ?? '',
    published: isoToLocalInput(image.published_at),
    validFrom: image.valid_from ?? '',
    validUntil: image.valid_until ?? '',
    country: image.country ?? '',
    notes: image.notes ?? '',
})

/**
 * Una lámina en grande, con lo que se puede cambiar (producto, tanda, fechas), su uso por semana y apagarla o encenderla.
 * Apagar pide confirmación y no borra: se vuelve a encender aquí mismo.
 */
const VersionDialog = ({ image, siblings, options, batches, onNavigate, onClose }: Props) => {
    const { busy, update, turnOff, turnOn } = useBankActions()
    const [form, setForm] = useState(() => image ? formOf(image) : null)
    const [formFor, setFormFor] = useState(image?.id ?? '')
    const [confirmOff, setConfirmOff] = useState(false)
    const [warnings, setWarnings] = useState<string[]>([])

    // Otra lámina (flechas o lista): el formulario vuelve a lo guardado de esa
    if (image && image.id !== formFor) {
        setFormFor(image.id)
        setForm(formOf(image))
        setWarnings([])
    }

    const index = image ? siblings.findIndex(item => item.id === image.id) : -1
    const prev = index > 0 ? siblings[index - 1] : null
    const next = index >= 0 && index < siblings.length - 1 ? siblings[index + 1] : null

    if (!image || !form) return null
    const saving = busy === image.id
    const original = formOf(image)
    const needsProduct = image.kind === 'product' || image.kind === 'howto'

    const changes: StrategyImageBody = {}
    if (needsProduct && form.product && form.product.key !== original.product?.key) {
        changes.product_name = form.product.name
        changes.skus = form.product.skus.length ? form.product.skus : null
    }
    if (form.batch.trim() !== original.batch) changes.batch = form.batch.trim() || null
    if (form.published !== original.published && form.published) changes.published_at = localInputToApi(form.published)
    if (form.validFrom !== original.validFrom) changes.valid_from = form.validFrom || null
    if (form.validUntil !== original.validUntil) changes.valid_until = form.validUntil || null
    if (form.country !== original.country) changes.country = (form.country || null) as StrategyCountry | null
    if (form.notes.trim() !== original.notes) changes.notes = form.notes.trim() || null
    const dirty = Object.keys(changes).length > 0
    const invalidRange = !!form.validFrom && !!form.validUntil && form.validUntil < form.validFrom

    const save = async () => {
        const saved = await update(image.id, changes)
        if (!saved) return
        setWarnings(saved.warnings ?? [])
        setForm(formOf(saved.image))
        toast.success(saved.warnings?.length ? 'Guardado, con un aviso' : 'Guardado')
    }

    const set = (patch: Partial<typeof form>) => setForm(current => current ? { ...current, ...patch } : current)
    const dims = sizeWarning(image.width, image.height)
    const weeks = image.usage?.weeks ?? []

    return (
        <Dialog open onOpenChange={open => { if (!open) onClose() }}>
            <DialogContent
                className="max-h-[calc(100dvh-2rem)] gap-0 overflow-y-auto p-0 sm:max-w-[960px]"
                onKeyDown={event => {
                    const target = event.target as HTMLElement
                    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return
                    if (event.key === 'ArrowLeft' && prev) onNavigate(prev)
                    if (event.key === 'ArrowRight' && next) onNavigate(next)
                }}
            >
                <div className="grid min-w-0 grid-cols-1 md:grid-cols-[minmax(0,400px)_minmax(0,1fr)]">
                    <div className="relative grid place-items-center bg-[color-mix(in_oklab,var(--foreground)_6%,transparent)] p-4 md:rounded-l-lg">
                        <img src={image.thumbnail_url} alt={imageName(image)} className={`max-h-[min(78dvh,680px)] w-auto max-w-full rounded-xl object-contain shadow-lg ${image.status === 'inactive' ? 'opacity-60 grayscale' : ''}`} />
                        {prev && (
                            <button type="button" onClick={() => onNavigate(prev)} className="absolute top-1/2 left-2 grid size-9 -translate-y-1/2 place-items-center rounded-full bg-black/45 text-white hover:bg-black/60" aria-label="La anterior">
                                <ChevronLeftIcon className="size-5" />
                            </button>
                        )}
                        {next && (
                            <button type="button" onClick={() => onNavigate(next)} className="absolute top-1/2 right-2 grid size-9 -translate-y-1/2 place-items-center rounded-full bg-black/45 text-white hover:bg-black/60" aria-label="La siguiente">
                                <ChevronRightIcon className="size-5" />
                            </button>
                        )}
                        {siblings.length > 1 && index >= 0 && (
                            <span className="absolute top-2 left-1/2 -translate-x-1/2 rounded-full bg-black/50 px-2.5 py-0.5 text-[11px] font-bold text-white tabular-nums">{index + 1} de {siblings.length}</span>
                        )}
                    </div>

                    <div className="grid min-w-0 content-start gap-4 p-5 sm:p-6">
                        <div className="grid gap-1.5 pr-6">
                            <div className="flex flex-wrap items-center gap-1.5">
                                <StatusTag status={image.status} />
                                {image.is_new && <span className="bk-tag new">Nueva</span>}
                                <span className="bk-tag muted">{KIND_LABEL[image.kind]}{image.slot ? ` · ${slotLabel(image.slot)}` : ''}</span>
                                {image.moment && <span className="bk-tag muted">Temporada: {image.moment.replace(/_/g, ' ')}</span>}
                            </div>
                            <DialogTitle className="text-[19px] leading-tight font-extrabold tracking-tight">{imageName(image)}</DialogTitle>
                            <DialogDescription className="text-[12.5px]">
                                {STATUS[image.status].hint}. {batchLabel(image.batch)} · publicada {dateTimeLabel(image.published_at)}
                                {image.valid_until ? ` · hasta el ${dayLabel(image.valid_until, true)}` : ''}
                            </DialogDescription>
                        </div>

                        {(dims || warnings.length > 0) && (
                            <div className="grid gap-1.5">
                                {dims && <p className="bk-note warn"><AlertTriangleIcon className="size-3.5" />{dims}</p>}
                                {warnings.map(text => <p key={text} className="bk-note warn"><AlertTriangleIcon className="size-3.5" />{text}</p>)}
                            </div>
                        )}

                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            {needsProduct && (
                                <div className="bk-field sm:col-span-2">
                                    Producto
                                    <ProductPicker value={form.product} options={options} onChange={product => set({ product })} />
                                </div>
                            )}
                            <label className="bk-field">
                                Tanda
                                <input className="bk-input" list="bk-batches" value={form.batch} onChange={event => set({ batch: event.target.value })} placeholder="2026-12" />
                            </label>
                            <label className="bk-field">
                                País
                                <select className="bk-input" value={form.country} onChange={event => set({ country: event.target.value })}>
                                    <option value="">Los dos</option>
                                    {(Object.keys(COUNTRY_LABEL) as StrategyCountry[]).map(code => <option key={code} value={code}>{COUNTRY_LABEL[code]}</option>)}
                                </select>
                            </label>
                            <label className="bk-field sm:col-span-2">
                                Se publica (hora de México)
                                <input className="bk-input" type="datetime-local" value={form.published} onChange={event => set({ published: event.target.value })} />
                            </label>
                            <label className="bk-field">
                                Vigente desde
                                <input className="bk-input" type="date" value={form.validFrom} onChange={event => set({ validFrom: event.target.value })} />
                            </label>
                            <label className="bk-field">
                                Vigente hasta <small>vacío = sin fecha de fin</small>
                                <input className="bk-input" type="date" value={form.validUntil} onChange={event => set({ validUntil: event.target.value })} />
                            </label>
                            <label className="bk-field sm:col-span-2">
                                Nota
                                <textarea className="bk-input" rows={2} value={form.notes} onChange={event => set({ notes: event.target.value })} placeholder="Para el equipo (no la ve la clienta)" />
                            </label>
                        </div>
                        <datalist id="bk-batches">{batches.map(batch => <option key={batch} value={batch}>{batchLabel(batch)}</option>)}</datalist>
                        {invalidRange && <p className="bk-note bad"><AlertTriangleIcon className="size-3.5" />La vigencia termina antes de empezar.</p>}

                        <div className="flex flex-wrap items-center gap-2">
                            <button type="button" className="bk-btn cta" onClick={save} disabled={!dirty || saving || invalidRange}>
                                {saving && <Loader2Icon className="size-3.5 animate-spin" />} Guardar cambios
                            </button>
                            {dirty && <button type="button" className="bk-btn ghost" onClick={() => setForm(original)} disabled={saving}>Deshacer</button>}
                            <span className="ml-auto" />
                            {image.active ? (
                                <button type="button" className="bk-btn danger" onClick={() => setConfirmOff(true)} disabled={saving}>
                                    <PowerOffIcon className="size-3.5" /> Apagar
                                </button>
                            ) : (
                                <button type="button" className="bk-btn" onClick={() => turnOn(image.id)} disabled={saving}>
                                    {saving ? <Loader2Icon className="size-3.5 animate-spin" /> : <PowerIcon className="size-3.5" />} Volver a encender
                                </button>
                            )}
                        </div>

                        <section className="grid gap-2 rounded-2xl border border-border p-3.5">
                            <div className="flex items-baseline justify-between gap-2">
                                <b className="text-[13px]">Uso de las últimas {weeks.length || 4} semanas</b>
                                <small className="text-[11.5px] text-muted-foreground">vista = se la mostró la app · compartida = la mandaron</small>
                            </div>
                            {weeks.length ? (
                                <>
                                    <UsageBars usage={image.usage} />
                                    <table className="w-full text-[12px] tabular-nums">
                                        <thead className="text-left text-[10.5px] tracking-wide text-muted-foreground uppercase">
                                            <tr><th className="py-1 font-bold">Semana del</th><th className="py-1 text-right font-bold">Vista</th><th className="py-1 text-right font-bold">Compartida</th></tr>
                                        </thead>
                                        <tbody>
                                            {weeks.map(week => (
                                                <tr key={week.week} className="border-t border-border">
                                                    <td className="py-1">{dayLabel(week.week)}</td>
                                                    <td className="py-1 text-right">{num(week.served)}</td>
                                                    <td className="py-1 text-right">{num(week.shared)}</td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </>
                            ) : <p className="text-[12px] text-muted-foreground">Todavía sin uso.</p>}
                        </section>

                        <p className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
                            <span>{image.width && image.height ? `${image.width}×${image.height}` : 'Medida desconocida'}{image.bytes ? ` · ${sizeLabel(image.bytes)}` : ''}</span>
                            <span>{image.source === 'repo' ? 'Venía del código (la de siempre)' : 'Cargada en el panel'}</span>
                            <a href={image.thumbnail_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-bold text-primary hover:underline">
                                Abrir en tamaño real <ExternalLinkIcon className="size-3" />
                            </a>
                        </p>
                    </div>
                </div>

                <AlertDialog open={confirmOff} onOpenChange={setConfirmOff}>
                    <AlertDialogContent>
                        <AlertDialogHeader>
                            <AlertDialogTitle>¿Apagar esta versión?</AlertDialogTitle>
                            <AlertDialogDescription>
                                «{imageName(image)}» deja de salirles a las clientas en su estrategia. No se borra: la puedes volver a encender cuando quieras.
                                {image.product_versions === 1 && image.status === 'active' ? ' Ojo: es la única vigente de este producto, se queda sin lámina.' : ''}
                            </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                            <AlertDialogCancel>No, dejarla</AlertDialogCancel>
                            <AlertDialogAction onClick={() => turnOff(image.id)} className="bg-rose-600 text-white hover:bg-rose-700">Sí, apagarla</AlertDialogAction>
                        </AlertDialogFooter>
                    </AlertDialogContent>
                </AlertDialog>
            </DialogContent>
        </Dialog>
    )
}

export default VersionDialog
