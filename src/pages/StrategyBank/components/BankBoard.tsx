import { useMemo, useState } from 'react'
import { GalleryVerticalEndIcon, LayoutGridIcon, ListIcon, PlusIcon, SearchIcon, UploadIcon } from 'lucide-react'

import { cn } from '@/lib/utils'
import { StrategyCountry, StrategyImage, StrategyImageKind } from '@/interfaces/strategyBank'
import { BankFilters, COUNTRY_LABEL, EMPTY_FILTERS, KIND_LABEL, STATUS, STATUS_ORDER, batchLabel, dayLabel, imageName, num, productKeyOf, slotLabel } from '../bank.utils'
import { Empty, Failed, StatusTag, UsageBars } from './parts'


const STEP = 60

interface Props {
    images: StrategyImage[] | undefined
    error: Error | null
    fetching: boolean
    onRetry: () => void
    batches: string[]
    filters: BankFilters
    onFilters: (filters: BankFilters) => void
    onOpen: (image: StrategyImage, siblings: StrategyImage[]) => void
    onOpenProduct: (productKey: string, name: string) => void
    onUpload: () => void
    onAddFor: (productKey: string, name: string) => void
}

const groupKey = (image: StrategyImage) => image.product_key ?? `${image.kind}:${image.slot ?? image.id}`

/**
 * El banco: todas las láminas con su miniatura, estado y uso; filtros por producto, estado, tanda, tipo y país (en la
 * pantalla, sin esperar al servidor). Dos vistas: todas las láminas, o una fila por producto para ver cuántas tiene cada
 * uno y compararlas.
 */
const BankBoard = ({ images, error, fetching, onRetry, batches, filters, onFilters, onOpen, onOpenProduct, onUpload, onAddFor }: Props) => {
    const [shown, setShown] = useState(STEP)
    const set = (patch: Partial<BankFilters>) => { onFilters({ ...filters, ...patch }); setShown(STEP) }

    const all = useMemo(() => images ?? [], [images])
    // Todo menos el estado: así cada pastilla dice cuántas hay con los demás filtros puestos
    const base = useMemo(() => {
        const words = productKeyOf(filters.query).split(' ').filter(Boolean)
        return all.filter(image => {
            if (filters.batch && (image.batch ?? '') !== filters.batch) return false
            if (filters.kind && image.kind !== filters.kind) return false
            if (filters.country && image.country !== null && image.country !== filters.country) return false
            if (words.length) {
                const haystack = `${image.product_key ?? ''} ${productKeyOf(image.title ?? '')} ${productKeyOf(slotLabel(image.slot))} ${image.key} ${image.skus.join(' ')}`
                if (!words.every(word => haystack.includes(word))) return false
            }
            return true
        })
    }, [all, filters.batch, filters.kind, filters.country, filters.query])
    const counts = useMemo(() => {
        const result: Record<string, number> = { all: base.length }
        STATUS_ORDER.forEach(status => { result[status] = base.filter(image => image.status === status).length })
        return result
    }, [base])
    const filtered = useMemo(() => filters.status === 'all' ? base : base.filter(image => image.status === filters.status), [base, filters.status])
    const groups = useMemo(() => {
        const map = new Map<string, StrategyImage[]>()
        filtered.forEach(image => { const key = groupKey(image); map.set(key, [...(map.get(key) ?? []), image]) })
        return [...map.entries()].map(([key, items]) => ({
            key, name: imageName(items[0]), items,
            active: items.filter(item => item.status === 'active').length,
        })).sort((a, b) => a.active - b.active || a.name.localeCompare(b.name, 'es'))
    }, [filtered])
    const batchOptions = useMemo(() => [...new Set([...batches, ...all.map(image => image.batch).filter((batch): batch is string => !!batch)])], [batches, all])
    const anyFilter = filters.query || filters.status !== 'all' || filters.batch || filters.kind || filters.country

    if (!images) {
        if (error) return <Failed title="No se pudo cargar el banco" onRetry={onRetry} busy={fetching} />
        return (
            <div className="grid gap-3" aria-busy aria-label="Cargando el banco">
                <span className="bk-skel h-[54px]" />
                <div className="bk-grid">{Array.from({ length: 12 }, (_, index) => <span key={index} className="bk-skel aspect-[9/16]" />)}</div>
            </div>
        )
    }

    if (all.length === 0) {
        return (
            <Empty icon={<GalleryVerticalEndIcon className="size-7" />} title="Todavía no hay láminas en el banco">
                <p className="max-w-[50ch] text-[12.5px] text-muted-foreground">Mientras esté vacío, la estrategia sigue saliendo con las láminas de siempre. Carga la primera tanda y desde ese momento salen de aquí.</p>
                <button type="button" className="bk-btn cta mt-2" onClick={onUpload}><UploadIcon className="size-4" /> Cargar una tanda</button>
            </Empty>
        )
    }

    return (
        <div className="grid min-w-0 grid-cols-1 gap-4">
            <section className="shell-glass grid min-w-0 gap-3 rounded-3xl px-4 py-3.5">
                <div className="flex flex-wrap items-center gap-2">
                    <label className="bk-search min-w-[200px] flex-1 sm:max-w-[300px]">
                        <SearchIcon className="size-3.5" />
                        <input className="bk-input" value={filters.query} onChange={event => set({ query: event.target.value })} placeholder="Buscar producto" aria-label="Buscar producto" />
                    </label>
                    <select className="bk-input w-auto" value={filters.batch} onChange={event => set({ batch: event.target.value })} aria-label="Tanda">
                        <option value="">Todas las tandas</option>
                        {batchOptions.map(batch => <option key={batch} value={batch}>{batchLabel(batch)}</option>)}
                    </select>
                    <select className="bk-input w-auto" value={filters.kind} onChange={event => set({ kind: event.target.value as BankFilters['kind'] })} aria-label="Tipo">
                        <option value="">Todo tipo</option>
                        {(Object.keys(KIND_LABEL) as StrategyImageKind[]).map(kind => <option key={kind} value={kind}>{KIND_LABEL[kind]}</option>)}
                    </select>
                    <select className="bk-input w-auto" value={filters.country} onChange={event => set({ country: event.target.value as BankFilters['country'] })} aria-label="País">
                        <option value="">Los dos países</option>
                        {(Object.keys(COUNTRY_LABEL) as StrategyCountry[]).map(code => <option key={code} value={code}>{COUNTRY_LABEL[code]}</option>)}
                    </select>
                    <div className="ml-auto flex items-center gap-1 rounded-full border border-border p-0.5" role="group" aria-label="Vista">
                        <button type="button" className={cn('bk-btn sm', filters.view === 'cards' ? '' : 'ghost')} aria-pressed={filters.view === 'cards'} onClick={() => set({ view: 'cards' })}><LayoutGridIcon className="size-3.5" /> Láminas</button>
                        <button type="button" className={cn('bk-btn sm', filters.view === 'products' ? '' : 'ghost')} aria-pressed={filters.view === 'products'} onClick={() => set({ view: 'products' })}><ListIcon className="size-3.5" /> Por producto</button>
                    </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <div className="bk-chips" role="group" aria-label="Estado">
                        <button type="button" className="bk-chip" aria-pressed={filters.status === 'all'} onClick={() => set({ status: 'all' })}>Todas <b>{num(counts.all)}</b></button>
                        {STATUS_ORDER.map(status => (
                            <button key={status} type="button" className="bk-chip" aria-pressed={filters.status === status} onClick={() => set({ status })} title={STATUS[status].hint}>
                                {STATUS[status].label}s <b>{num(counts[status])}</b>
                            </button>
                        ))}
                    </div>
                    {anyFilter && <button type="button" className="ml-auto text-[12px] font-bold text-primary hover:underline" onClick={() => { onFilters({ ...EMPTY_FILTERS, view: filters.view }); setShown(STEP) }}>Quitar filtros</button>}
                </div>
            </section>

            {filtered.length === 0 ? (
                <p className="shell-glass rounded-3xl px-5 py-10 text-center text-[13px] text-muted-foreground">
                    Ninguna lámina con esos filtros. <button type="button" className="font-bold text-primary hover:underline" onClick={() => onFilters({ ...EMPTY_FILTERS, view: filters.view })}>Quitar filtros</button>
                </p>
            ) : filters.view === 'cards' ? (
                <>
                    <p className="text-[12px] text-muted-foreground">{filtered.length === all.length ? `${num(all.length)} láminas en el banco` : `${num(filtered.length)} de ${num(all.length)} láminas`} · de la más reciente a la más vieja</p>
                    <div className="bk-grid">
                        {filtered.slice(0, shown).map(image => (
                            <article key={image.id} className={cn('bk-card', image.status === 'inactive' && 'is-off')}>
                                <button type="button" className="bk-thumb" onClick={() => onOpen(image, filtered)} aria-label={`Ver en grande: ${imageName(image)}`}>
                                    <img src={image.thumbnail_url} alt="" loading="lazy" decoding="async" />
                                    <StatusTag status={image.status} />
                                    {image.is_new && <span className="bk-tag new r">Nueva</span>}
                                </button>
                                <div className="bk-card-b">
                                    <b title={imageName(image)}>{imageName(image)}</b>
                                    <small>{batchLabel(image.batch)} · {dayLabel(image.published_at)}{image.kind !== 'product' ? ` · ${KIND_LABEL[image.kind]}` : ''}</small>
                                    {image.product_key && image.kind === 'product' && (
                                        <button type="button" className="justify-self-start text-left text-[11px] font-bold text-primary hover:underline" onClick={() => onOpenProduct(image.product_key!, imageName(image))}>
                                            {image.product_versions ?? 0} vigente{image.product_versions === 1 ? '' : 's'} · comparar
                                        </button>
                                    )}
                                    <UsageBars usage={image.usage} />
                                </div>
                            </article>
                        ))}
                    </div>
                    {filtered.length > shown && (
                        <div className="flex justify-center">
                            <button type="button" className="bk-btn" onClick={() => setShown(value => value + STEP * 2)}>Ver {num(Math.min(STEP * 2, filtered.length - shown))} más de {num(filtered.length - shown)}</button>
                        </div>
                    )}
                </>
            ) : (
                <section className="shell-glass min-w-0 overflow-hidden rounded-3xl">
                    <p className="border-b border-border px-[18px] py-2.5 text-[12px] text-muted-foreground">{num(groups.length)} {groups.length === 1 ? 'producto o portada' : 'productos y portadas'} · primero los que tienen menos vigentes</p>
                    {groups.slice(0, shown).map(group => {
                        const productKey = group.items[0].product_key
                        return (
                            <div key={group.key} className="bk-prod">
                                <div className="min-w-0">
                                    <b className="block truncate text-[13.5px] font-extrabold" title={group.name}>{group.name}</b>
                                    <span className="mt-1 flex flex-wrap gap-1">
                                        <span className={cn('bk-tag', group.active === 0 ? 'hot' : group.active === 1 ? 'warn' : 'ok')}>{group.active} vigente{group.active === 1 ? '' : 's'}</span>
                                        {STATUS_ORDER.filter(status => status !== 'active').map(status => {
                                            const count = group.items.filter(item => item.status === status).length
                                            return count ? <span key={status} className={cn('bk-tag', STATUS[status].tone)}>{count} {STATUS[status].label.toLowerCase()}{count === 1 ? '' : 's'}</span> : null
                                        })}
                                    </span>
                                </div>
                                <div className="bk-strip">
                                    {group.items.slice(0, 10).map(image => (
                                        <button key={image.id} type="button" className={cn(image.status === 'inactive' && 'is-off')} onClick={() => onOpen(image, group.items)} title={`${STATUS[image.status].label} · ${batchLabel(image.batch)}`}>
                                            <img src={image.thumbnail_url} alt="" loading="lazy" decoding="async" />
                                        </button>
                                    ))}
                                    {group.items.length > 10 && <span className="self-center text-[11px] text-muted-foreground">+{group.items.length - 10}</span>}
                                </div>
                                <div className="flex items-center gap-1.5 md:justify-end">
                                    {productKey && <button type="button" className="bk-btn sm" onClick={() => onOpenProduct(productKey, group.name)}>Comparar</button>}
                                    {productKey && group.items[0].kind === 'product' && (
                                        <button type="button" className="bk-btn sm ghost" onClick={() => onAddFor(productKey, group.name)} aria-label={`Agregar versión de ${group.name}`}><PlusIcon className="size-3.5" /> Versión</button>
                                    )}
                                </div>
                            </div>
                        )
                    })}
                    {groups.length > shown && (
                        <div className="flex justify-center p-3">
                            <button type="button" className="bk-btn sm" onClick={() => setShown(value => value + STEP * 2)}>Ver {num(Math.min(STEP * 2, groups.length - shown))} más</button>
                        </div>
                    )}
                </section>
            )}
        </div>
    )
}

export default BankBoard
