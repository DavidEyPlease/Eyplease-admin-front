import { useEffect, useMemo, useRef, useState } from 'react'
import { AlertTriangleIcon, CheckCircle2Icon, ImagePlusIcon, Loader2Icon, RotateCwIcon, SparklesIcon, UploadIcon, XCircleIcon, XIcon } from 'lucide-react'
import { toast } from 'sonner'

import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/uishadcn/ui/dialog'
import { cn } from '@/lib/utils'
import { StrategyCountry, StrategyImageBody, StrategyImageKind } from '@/interfaces/strategyBank'
import {
    COUNTRY_LABEL, KIND_LABEL, ProductOption, SLOT_LABEL, batchLabel, currentBatch, errorText, localInputToApi, num, sizeLabel, sizeWarning, suggestProduct,
} from '../bank.utils'
import { uploadStrategyImage } from '../useStrategyBank'
import ProductPicker from './ProductPicker'

const MAX_BYTES = 8 * 1024 * 1024
const TYPES = ['image/jpeg', 'image/png', 'image/webp']
const AT_ONCE = 3

type RowStatus = 'ready' | 'uploading' | 'saving' | 'done' | 'error'

interface Row {
    id: string
    file: File
    url: string
    width: number | null
    height: number | null
    kind: StrategyImageKind
    product: ProductOption | null
    /** El producto lo propuso el nombre del archivo (no lo escogió nadie) */
    suggested: boolean
    slot: string
    /** Lo propio de esta imagen; vacío = lo de toda la tanda */
    own: { batch: string, publishAt: string, validUntil: string } | null
    status: RowStatus
    progress: number
    error: string
    warnings: string[]
    /** No se puede cargar tal cual (tipo o peso): se dice y se salta */
    blocked: string
}

interface Props {
    /** Desde «Agregar versión»: todas las imágenes nuevas llevan ese producto */
    preset: ProductOption | null
    options: ProductOption[]
    batches: string[]
    onClose: (uploaded: number) => void
}

const measure = (url: string) => new Promise<{ width: number | null, height: number | null }>(resolve => {
    const img = new Image()
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight })
    img.onerror = () => resolve({ width: null, height: null })
    img.src = url
})

const needsProduct = (kind: StrategyImageKind) => kind === 'product' || kind === 'howto'

/** Lo que le falta a una imagen para poder cargarse (o null si está lista). */
const missing = (row: Row) => {
    if (row.blocked) return row.blocked
    if (needsProduct(row.kind) && !row.product) return 'Falta escoger el producto'
    if (!needsProduct(row.kind) && !row.slot.trim()) return row.kind === 'idea' ? 'Falta la clave de la idea' : 'Falta de qué es la portada'
    return null
}

/**
 * Cargar una tanda: se arrastran (o escogen) muchas imágenes a la vez; cada una propone su producto por el nombre del
 * archivo y se corrige con el buscador. Una sola tanda, fecha y vigencia para todas, que se puede cambiar por imagen.
 * Se suben de 3 en 3, cada una con su avance; si una falla, las demás siguen y al final se reintentan sólo las que fallaron.
 */
const UploadDialog = ({ preset, options, batches, onClose }: Props) => {
    const [rows, setRows] = useState<Row[]>([])
    const [batch, setBatch] = useState(currentBatch)
    const [publishMode, setPublishMode] = useState<'now' | 'at'>('now')
    const [publishAt, setPublishAt] = useState('')
    const [validFrom, setValidFrom] = useState('')
    const [validUntil, setValidUntil] = useState('')
    const [country, setCountry] = useState<StrategyCountry | ''>('')
    const [notes, setNotes] = useState('')
    const [over, setOver] = useState(false)
    const [running, setRunning] = useState(false)
    const [onlyPending, setOnlyPending] = useState(false)
    const inputRef = useRef<HTMLInputElement>(null)
    const urls = useRef<string[]>([])

    useEffect(() => () => urls.current.forEach(url => URL.revokeObjectURL(url)), [])

    const patch = (id: string, change: Partial<Row>) => setRows(current => current.map(row => row.id === id ? { ...row, ...change } : row))

    const addFiles = async (list: FileList | File[]) => {
        const files = [...list].filter(file => file.type.startsWith('image/') || /\.(jpe?g|png|webp)$/i.test(file.name))
        const skipped = list.length - files.length
        if (skipped > 0) toast.warning(`${skipped} ${skipped === 1 ? 'archivo no es imagen y se dejó' : 'archivos no son imágenes y se dejaron'} fuera`)
        const known = new Set(rows.map(row => `${row.file.name}|${row.file.size}`))
        const fresh = files.filter(file => !known.has(`${file.name}|${file.size}`))
        if (fresh.length < files.length) toast.message(`${files.length - fresh.length} ya estaba${files.length - fresh.length === 1 ? '' : 'n'} en la lista`)
        const added = await Promise.all(fresh.map(async file => {
            const url = URL.createObjectURL(file)
            urls.current.push(url)
            const { width, height } = await measure(url)
            const suggestion = preset ?? suggestProduct(file.name, options)
            const blocked = !TYPES.includes(file.type)
                ? 'Tiene que ser JPG, PNG o WebP'
                : file.size > MAX_BYTES ? `Pesa ${sizeLabel(file.size)}; el tope es 8 MB` : ''
            return {
                id: `${file.name}-${file.size}-${Math.random().toString(36).slice(2, 7)}`,
                file, url, width, height, kind: 'product', product: suggestion, suggested: !preset && !!suggestion, slot: '', own: null,
                status: 'ready', progress: 0, error: '', warnings: [], blocked,
            } satisfies Row
        }))
        setRows(current => [...current, ...added])
    }

    const remove = (id: string) => setRows(current => current.filter(row => row.id !== id))

    const bodyOf = (row: Row): Omit<StrategyImageBody, 'file_uri'> => {
        const rowBatch = (row.own?.batch || batch).trim() || null
        const at = row.own?.publishAt || (publishMode === 'at' ? publishAt : '')
        return {
            kind: row.kind,
            ...(needsProduct(row.kind)
                ? { product_name: row.product!.name, skus: row.product!.skus.length ? row.product!.skus : null }
                : { slot: row.slot.trim() }),
            batch: rowBatch,
            ...(at ? { published_at: localInputToApi(at) } : {}),
            // «Vigente desde» sólo se ve con «Vigente hasta» puesto: si lo vaciaron, no se manda lo que quedó escondido
            valid_from: (validUntil && validFrom) || null,
            valid_until: (row.own?.validUntil || validUntil) || null,
            country: country || null,
            notes: notes.trim() || null,
        }
    }

    const start = async (only?: Row[]) => {
        const queue = (only ?? rows.filter(row => row.status === 'ready')).filter(row => !missing(row))
        if (!queue.length) return
        setRunning(true)
        queue.forEach(row => patch(row.id, { status: 'uploading', progress: 0, error: '', warnings: [] }))
        let next = 0
        const worker = async () => {
            while (next < queue.length) {
                const row = queue[next++]
                try {
                    const saved = await uploadStrategyImage(row.file, bodyOf(row), fraction => {
                        patch(row.id, fraction >= 1 ? { progress: 1, status: 'saving' } : { progress: fraction })
                    })
                    patch(row.id, { status: 'done', progress: 1, warnings: saved?.warnings ?? [] })
                } catch (error) {
                    patch(row.id, { status: 'error', error: errorText(error, 'No se pudo cargar') })
                }
            }
        }
        await Promise.all(Array.from({ length: Math.min(AT_ONCE, queue.length) }, worker))
        setRunning(false)
    }

    const stats = useMemo(() => {
        const done = rows.filter(row => row.status === 'done')
        return {
            total: rows.length,
            ready: rows.filter(row => row.status === 'ready' && !missing(row)).length,
            pending: rows.filter(row => row.status !== 'done' && missing(row)).length,
            suggested: rows.filter(row => row.suggested && row.product).length,
            sizeWarned: rows.filter(row => sizeWarning(row.width, row.height)).length,
            done: done.length,
            failed: rows.filter(row => row.status === 'error').length,
            warned: done.filter(row => row.warnings.length).length,
            busy: rows.filter(row => row.status === 'uploading' || row.status === 'saving').length,
        }
    }, [rows])
    const finished = !running && stats.done > 0 && stats.ready === 0 && stats.busy === 0
    const shownRows = onlyPending ? rows.filter(row => row.status !== 'done' && (missing(row) || row.status === 'error' || (row.product && !row.product.inStock && needsProduct(row.kind)))) : rows

    const close = () => {
        if (running) { toast.warning('Espera a que terminen de subirse'); return }
        if (stats.ready > 0 && stats.done === 0 && !window.confirm(`Hay ${stats.ready} ${stats.ready === 1 ? 'imagen lista' : 'imágenes listas'} sin cargar. ¿Cerrar de todos modos?`)) return
        onClose(stats.done)
    }

    const onDrop = (event: React.DragEvent) => {
        event.preventDefault()
        setOver(false)
        if (running) return
        if (event.dataTransfer.files?.length) addFiles(event.dataTransfer.files)
    }

    return (
        <Dialog open onOpenChange={open => { if (!open) close() }}>
            <DialogContent
                className="flex max-h-[calc(100dvh-2rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-[min(1040px,calc(100vw-2rem))]"
                onDragOver={event => { event.preventDefault(); if (!running) setOver(true) }}
                onDragLeave={event => { if (event.currentTarget === event.target) setOver(false) }}
                onDrop={onDrop}
                onInteractOutside={event => event.preventDefault()}
            >
                <div className="grid gap-1 border-b border-border px-5 pt-5 pb-4 pr-12 sm:px-6">
                    <p className="text-[10.5px] font-extrabold tracking-[.14em] text-[#6C47FF] uppercase dark:text-[#A894FF]">Tu estrategia · Cargar</p>
                    <DialogTitle className="text-[20px] leading-tight font-extrabold tracking-tight">
                        {preset ? <>Agregar versión de «{preset.name}»</> : 'Cargar una tanda'}
                    </DialogTitle>
                    <DialogDescription className="text-[12.5px]">
                        {preset
                            ? 'Arrastra aquí la imagen (o varias): todas quedan como versiones de este producto.'
                            : 'Arrastra aquí todas las imágenes del ZIP ya descomprimido (PNG o JPG verticales de 1080×1920). Cada una propone su producto por el nombre del archivo; corrígelo si hace falta.'}
                    </DialogDescription>
                </div>

                <div className="grid min-h-0 flex-1 grid-cols-1 overflow-y-auto">
                    {/* Lo de toda la tanda */}
                    <section className="grid gap-3 border-b border-border px-5 py-4 sm:px-6">
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                            <label className="bk-field">
                                Tanda
                                <input className="bk-input" list="bk-upload-batches" value={batch} onChange={event => setBatch(event.target.value)} disabled={running} placeholder={currentBatch()} />
                                <small>{batchLabel(batch.trim() || currentBatch())}</small>
                            </label>
                            <label className="bk-field">
                                Se publica
                                <select className="bk-input" value={publishMode} onChange={event => setPublishMode(event.target.value as 'now' | 'at')} disabled={running}>
                                    <option value="now">En cuanto se carguen</option>
                                    <option value="at">En una fecha</option>
                                </select>
                                {publishMode === 'at' && <input className="bk-input" type="datetime-local" value={publishAt} onChange={event => setPublishAt(event.target.value)} disabled={running} aria-label="Fecha de publicación (hora de México)" />}
                            </label>
                            <label className="bk-field">
                                Vigente hasta <small>sólo si es de temporada</small>
                                <input className="bk-input" type="date" value={validUntil} onChange={event => setValidUntil(event.target.value)} disabled={running} />
                                {validUntil && (
                                    <input className="bk-input" type="date" value={validFrom} onChange={event => setValidFrom(event.target.value)} disabled={running} aria-label="Vigente desde" title="Vigente desde (opcional)" />
                                )}
                            </label>
                            <label className="bk-field">
                                País
                                <select className="bk-input" value={country} onChange={event => setCountry(event.target.value as StrategyCountry | '')} disabled={running}>
                                    <option value="">Los dos</option>
                                    {(Object.keys(COUNTRY_LABEL) as StrategyCountry[]).map(code => <option key={code} value={code}>{COUNTRY_LABEL[code]}</option>)}
                                </select>
                            </label>
                        </div>
                        <label className="bk-field">
                            Nota para el equipo <small>opcional; no la ve la clienta</small>
                            <input className="bk-input" value={notes} onChange={event => setNotes(event.target.value)} disabled={running} placeholder="Tanda de diciembre de Astra" />
                        </label>
                        <datalist id="bk-upload-batches">{batches.map(item => <option key={item} value={item}>{batchLabel(item)}</option>)}</datalist>
                        {publishMode === 'at' && !publishAt && <p className="bk-note warn"><AlertTriangleIcon className="size-3.5" />Escoge la fecha, o se publican en cuanto se carguen.</p>}
                        {validFrom && validUntil && validUntil < validFrom && <p className="bk-note bad"><AlertTriangleIcon className="size-3.5" />La vigencia termina antes de empezar.</p>}
                    </section>

                    <section className="grid content-start gap-3 px-5 py-4 sm:px-6">
                        <button
                            type="button"
                            className={cn('bk-drop', over && 'is-over', rows.length > 0 && 'compact')}
                            onClick={() => inputRef.current?.click()}
                            disabled={running}
                        >
                            <ImagePlusIcon className={cn('text-primary', rows.length ? 'size-4' : 'size-7')} />
                            <b className="text-[13.5px]">{rows.length ? 'Agregar más imágenes' : 'Arrastra las imágenes aquí o haz clic para escogerlas'}</b>
                            {!rows.length && <small className="text-[12px] text-muted-foreground">Puedes escoger muchas a la vez. JPG, PNG o WebP, hasta 8 MB cada una.</small>}
                        </button>
                        <input
                            ref={inputRef}
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            multiple
                            hidden
                            onChange={event => { if (event.target.files?.length) addFiles(event.target.files); event.target.value = '' }}
                        />

                        {rows.length > 0 && (
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-muted-foreground">
                                <span><b className="text-foreground">{num(stats.total)}</b> {stats.total === 1 ? 'imagen' : 'imágenes'}</span>
                                {!preset && <span><SparklesIcon className="mr-1 inline size-3 text-primary" />{num(stats.suggested)} con producto propuesto por el nombre</span>}
                                {stats.pending > 0 && <span className="font-bold text-rose-600 dark:text-rose-400">{num(stats.pending)} con algo por corregir</span>}
                                {stats.sizeWarned > 0 && <span className="text-amber-700 dark:text-amber-300">{num(stats.sizeWarned)} no miden 1080×1920</span>}
                                <label className="ml-auto inline-flex cursor-pointer items-center gap-1.5 font-semibold">
                                    <input type="checkbox" checked={onlyPending} onChange={event => setOnlyPending(event.target.checked)} className="accent-[#6C47FF]" />
                                    Sólo las que necesitan algo
                                </label>
                            </div>
                        )}

                        <div className="grid min-w-0 grid-cols-1 gap-2">
                            {shownRows.map(row => {
                                const lack = row.status !== 'done' ? missing(row) : null
                                const dims = sizeWarning(row.width, row.height)
                                const noStock = needsProduct(row.kind) && row.product && !row.product.inStock && row.status !== 'done'
                                const editable = row.status === 'ready' || row.status === 'error'
                                return (
                                    <div key={row.id} className={cn('bk-up', row.status === 'error' && 'is-error', row.status === 'done' && 'is-done')}>
                                        <a href={row.url} target="_blank" rel="noreferrer" title="Ver en grande"><img src={row.url} alt="" /></a>
                                        <div className="grid min-w-0 gap-1.5">
                                            <div className="flex min-w-0 flex-wrap items-baseline gap-x-2">
                                                <b className="min-w-0 truncate text-[12.5px]" title={row.file.name}>{row.file.name}</b>
                                                <small className="text-[11px] text-muted-foreground">{row.width && row.height ? `${row.width}×${row.height} · ` : ''}{sizeLabel(row.file.size)}</small>
                                            </div>
                                            <div className="grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-[150px_minmax(0,1fr)]">
                                                <select
                                                    className="bk-input h-[34px]"
                                                    value={row.kind}
                                                    disabled={!editable || running}
                                                    onChange={event => patch(row.id, { kind: event.target.value as StrategyImageKind })}
                                                    aria-label="Tipo de lámina"
                                                >
                                                    {(Object.keys(KIND_LABEL) as StrategyImageKind[]).map(kind => <option key={kind} value={kind}>{KIND_LABEL[kind]}</option>)}
                                                </select>
                                                {needsProduct(row.kind) ? (
                                                    <ProductPicker
                                                        value={row.product}
                                                        options={options}
                                                        disabled={!editable || running}
                                                        onChange={product => patch(row.id, { product, suggested: false })}
                                                    />
                                                ) : row.kind === 'cover' ? (
                                                    <select className="bk-input h-[34px]" value={row.slot} disabled={!editable || running} onChange={event => patch(row.id, { slot: event.target.value })} aria-label="De qué es la portada">
                                                        <option value="">¿De qué es la portada?</option>
                                                        {Object.entries(SLOT_LABEL).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                                                    </select>
                                                ) : (
                                                    <input className="bk-input h-[34px]" value={row.slot} disabled={!editable || running} onChange={event => patch(row.id, { slot: event.target.value.toLowerCase().replace(/[^0-9a-z_:]/g, '_') })} placeholder="Clave de la idea (p. ej. intercambio)" aria-label="Clave de la idea" />
                                                )}
                                            </div>

                                            {editable && !running && ((row.suggested && row.product) || !row.own) && (
                                                <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                                                    {row.suggested && row.product && <p className="bk-note text-muted-foreground"><SparklesIcon className="size-3.5 text-primary" />Propuesto por el nombre del archivo: revisa que sea ese.</p>}
                                                    {!row.own && (
                                                        <button type="button" className="text-[11.5px] font-bold text-primary hover:underline" onClick={() => patch(row.id, { own: { batch: '', publishAt: '', validUntil: '' } })}>
                                                            Otra tanda o fecha sólo para esta
                                                        </button>
                                                    )}
                                                </div>
                                            )}
                                            {lack && <p className="bk-note bad"><AlertTriangleIcon className="size-3.5" />{lack}</p>}
                                            {dims && row.status !== 'done' && <p className="bk-note warn"><AlertTriangleIcon className="size-3.5" />{dims}</p>}
                                            {noStock && <p className="bk-note warn"><AlertTriangleIcon className="size-3.5" />Nadie tiene «{row.product!.name}» en existencia hoy: revisa que el nombre sea como lo enseña la estrategia (se carga de todos modos).</p>}
                                            {row.status === 'error' && <p className="bk-note bad"><XCircleIcon className="size-3.5" />{row.error}</p>}
                                            {row.status === 'done' && (
                                                <p className="bk-note ok"><CheckCircle2Icon className="size-3.5" />Cargada{row.product ? ` como versión de «${row.product.name}»` : ''}.</p>
                                            )}
                                            {row.status === 'done' && row.warnings.map(text => <p key={text} className="bk-note warn"><AlertTriangleIcon className="size-3.5" />{text}</p>)}
                                            {(row.status === 'uploading' || row.status === 'saving') && (
                                                <div className="grid gap-1">
                                                    <span className="bk-prog"><i style={{ width: `${Math.max(4, Math.round(row.progress * 100))}%` }} /></span>
                                                    <small className="text-[11px] text-muted-foreground">{row.status === 'saving' ? 'Guardando en el banco…' : `Subiendo… ${Math.round(row.progress * 100)} %`}</small>
                                                </div>
                                            )}

                                            {editable && !running && row.own && (
                                                <div className="grid grid-cols-1 gap-2 rounded-xl border border-dashed border-border p-2.5 sm:grid-cols-3">
                                                    <label className="bk-field">Tanda<input className="bk-input h-[32px]" list="bk-upload-batches" value={row.own.batch} placeholder={batch} onChange={event => patch(row.id, { own: { ...row.own!, batch: event.target.value } })} /></label>
                                                    <label className="bk-field">Se publica<input className="bk-input h-[32px]" type="datetime-local" value={row.own.publishAt} onChange={event => patch(row.id, { own: { ...row.own!, publishAt: event.target.value } })} /></label>
                                                    <label className="bk-field">Vigente hasta<input className="bk-input h-[32px]" type="date" value={row.own.validUntil} onChange={event => patch(row.id, { own: { ...row.own!, validUntil: event.target.value } })} /></label>
                                                    <button type="button" className="justify-self-start text-[11.5px] font-bold text-primary hover:underline sm:col-span-3" onClick={() => patch(row.id, { own: null })}>Usar lo de toda la tanda</button>
                                                </div>
                                            )}
                                        </div>
                                        <div className="flex flex-col items-end gap-2">
                                            {row.status === 'done' ? <span className="bk-tag ok">Lista</span>
                                                : row.status === 'error' ? <span className="bk-tag hot">Falló</span>
                                                : row.status === 'uploading' || row.status === 'saving' ? <Loader2Icon className="size-4 animate-spin text-primary" />
                                                : lack ? <span className="bk-tag hot">Falta algo</span>
                                                : <span className="bk-tag muted">En espera</span>}
                                            {editable && !running && (
                                                <button type="button" className="grid size-7 place-items-center rounded-full text-muted-foreground hover:bg-accent hover:text-foreground" onClick={() => remove(row.id)} aria-label={`Quitar ${row.file.name}`}>
                                                    <XIcon className="size-4" />
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                )
                            })}
                            {onlyPending && shownRows.length === 0 && rows.length > 0 && <p className="py-4 text-center text-[12.5px] text-muted-foreground">Ninguna necesita nada.</p>}
                        </div>
                    </section>
                </div>

                <footer className="flex flex-wrap items-center gap-2 border-t border-border bg-[color-mix(in_oklab,var(--card)_80%,transparent)] px-5 py-3.5 sm:px-6">
                    <p className="min-w-0 basis-full text-[12.5px] text-muted-foreground sm:flex-1 sm:basis-auto" aria-live="polite">
                        {running
                            ? <>Cargando: <b className="text-foreground">{num(stats.done)}</b> de {num(stats.done + stats.busy + stats.ready)}{stats.failed ? ` · ${stats.failed} ${stats.failed === 1 ? 'falló' : 'fallaron'}` : ''}</>
                            : finished
                                ? <><b className="text-foreground">{num(stats.done)} {stats.done === 1 ? 'cargada' : 'cargadas'}</b>{stats.warned ? ` · ${stats.warned} con aviso` : ''}{stats.failed ? <span className="font-bold text-rose-600 dark:text-rose-400"> · {stats.failed} {stats.failed === 1 ? 'falló' : 'fallaron'}</span> : ''}{stats.pending ? ` · ${stats.pending} sin cargar (les falta algo)` : ''}. Ya están en el banco; las vigentes les salen a las clientas en unos minutos.</>
                                : rows.length === 0
                                    ? 'Todavía no hay imágenes.'
                                    : <>{num(stats.ready)} {stats.ready === 1 ? 'lista' : 'listas'} para cargar{stats.pending ? ` · ${stats.pending} con algo por corregir (no se cargan hasta arreglarlo)` : ''}{stats.done ? ` · ${stats.done} ya cargadas` : ''}</>}
                    </p>
                    {stats.failed > 0 && !running && (
                        <button type="button" className="bk-btn" onClick={() => start(rows.filter(row => row.status === 'error'))}>
                            <RotateCwIcon className="size-3.5" /> Reintentar {stats.failed === 1 ? 'la que falló' : `las ${stats.failed} que fallaron`}
                        </button>
                    )}
                    {finished ? (
                        <button type="button" className="bk-btn cta" onClick={() => onClose(stats.done)}>Listo, ver el banco</button>
                    ) : (
                        <>
                            <button type="button" className="bk-btn ghost" onClick={close} disabled={running}>Cancelar</button>
                            <button type="button" className="bk-btn cta" onClick={() => start()} disabled={running || stats.ready <= 0 || (!!validFrom && !!validUntil && validUntil < validFrom)}>
                                {running ? <Loader2Icon className="size-3.5 animate-spin" /> : <UploadIcon className="size-3.5" />}
                                {running ? 'Cargando…' : `Cargar ${num(stats.ready)} ${stats.ready === 1 ? 'imagen' : 'imágenes'}`}
                            </button>
                        </>
                    )}
                </footer>
            </DialogContent>
        </Dialog>
    )
}

export default UploadDialog
