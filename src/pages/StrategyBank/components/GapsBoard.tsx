import { useMemo, useState } from 'react'
import { CopyIcon, ImageOffIcon, Loader2Icon, PackageSearchIcon, PlusIcon, RefreshCwIcon, SearchIcon } from 'lucide-react'
import { toast } from 'sonner'

import { cn } from '@/lib/utils'
import { StrategyCountry, StrategyGapItem, StrategyGaps } from '@/interfaces/strategyBank'
import { agoLabel, dayLabel, money, num, productKeyOf } from '../bank.utils'
import { Empty, Failed } from './parts'

type Coverage = 'none' | 'one' | 'more' | 'all'
const COVERAGE: Array<{ value: Coverage, label: string, test: (item: StrategyGapItem) => boolean }> = [
    { value: 'all', label: 'Todos', test: () => true },
    { value: 'none', label: 'Sin ninguna versión', test: item => item.versions === 0 },
    { value: 'one', label: 'Con una sola', test: item => item.versions === 1 },
    { value: 'more', label: 'Con varias', test: item => item.versions > 1 },
]
const STEP = 60

interface Props {
    gaps: StrategyGaps | undefined
    error: Error | null
    fetching: boolean
    onRetry: () => void
    country: StrategyCountry | null
    onCountry: (country: StrategyCountry | null) => void
    onRefresh: () => void
    refreshing: boolean
    onAdd: (item: StrategyGapItem) => void
    onOpenProduct: (productKey: string, name: string) => void
}

const Tile = ({ label, value, unit, sub, tone }: { label: string, value: string, unit?: string, sub: string, tone: 'ok' | 'warn' | 'bad' | 'plain' }) => (
    <div className={cn('bk-tile shell-glass pulse-rise', tone)}>
        <span className="bk-tile-l">{label}</span>
        <span className="bk-big">{value}{unit && <small>{unit}</small>}</span>
        <span className="bk-tile-s">{sub}</span>
    </div>
)

/**
 * Qué producir este mes: lo que más cuentas tienen en existencia y menos versiones tiene. El orden es el de la API: sin
 * ninguna versión primero, luego con una sola; dentro, más cuentas y más valor.
 */
const GapsBoard = ({ gaps, error, fetching, onRetry, country, onCountry, onRefresh, refreshing, onAdd, onOpenProduct }: Props) => {
    const [coverage, setCoverage] = useState<Coverage>('all')
    const [query, setQuery] = useState('')
    const [shown, setShown] = useState(STEP)

    const items = useMemo(() => gaps?.items ?? [], [gaps])
    const counts = useMemo(() => Object.fromEntries(COVERAGE.map(option => [option.value, items.filter(option.test).length])) as Record<Coverage, number>, [items])
    const filtered = useMemo(() => {
        const words = productKeyOf(query).split(' ').filter(Boolean)
        const test = COVERAGE.find(option => option.value === coverage)!.test
        return items.filter(item => test(item) && words.every(word => item.product_key.includes(word) || item.skus.some(sku => sku.includes(word))))
    }, [items, coverage, query])

    if (!gaps) {
        if (error) return <Failed title="No se pudo cargar el tablero de huecos" onRetry={onRetry} busy={fetching} />
        return (
            <div className="grid gap-3" aria-busy aria-label="Cargando el tablero">
                <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">{[0, 1, 2, 3].map(index => <span key={index} className="bk-skel h-[100px]" />)}</div>
                <span className="bk-skel h-[420px]" />
            </div>
        )
    }

    const totals = gaps.totals
    const copyList = async () => {
        const lines = filtered.map(item => `${item.name} · ${item.accounts} ${item.accounts === 1 ? 'cuenta' : 'cuentas'} · ${item.versions === 0 ? 'sin versión' : `${item.versions} ${item.versions === 1 ? 'versión' : 'versiones'}`}`)
        try {
            await navigator.clipboard.writeText(lines.join('\n'))
            toast.success(`Lista copiada: ${filtered.length} ${filtered.length === 1 ? 'producto' : 'productos'}`)
        } catch {
            toast.error('No se pudo copiar')
        }
    }

    return (
        <div className="grid min-w-0 grid-cols-1 gap-4">
            <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
                <Tile label="En existencia" value={num(totals.products)} unit="productos" sub="Los que tienen hoy las cuentas activas de paga" tone="plain" />
                <Tile label="Sin ninguna versión" value={num(totals.without_image)} sub={totals.without_image ? 'A esos no les sale lámina: lo primero por producir' : 'Todos tienen al menos una'} tone={totals.without_image ? 'bad' : 'ok'} />
                <Tile label="Con una sola" value={num(totals.with_one)} sub="Les sale siempre la misma: una segunda ayuda a no repetir" tone={totals.with_one ? 'warn' : 'ok'} />
                <Tile
                    label="Cobertura"
                    value={totals.coverage === null ? '—' : `${totals.coverage.toLocaleString('es-MX')} %`}
                    sub="De cada 100 productos en existencia (por cuenta que lo tiene), cuántos ya tienen lámina"
                    tone={(totals.coverage ?? 0) >= 85 ? 'ok' : (totals.coverage ?? 0) >= 60 ? 'warn' : 'bad'}
                />
            </div>

            <section className="shell-glass min-w-0 overflow-hidden rounded-3xl">
                <div className="flex flex-wrap items-center gap-2 border-b border-border px-4 py-3">
                    <div className="bk-chips" role="group" aria-label="Cuántas versiones tiene">
                        {COVERAGE.map(option => (
                            <button key={option.value} type="button" className="bk-chip" aria-pressed={coverage === option.value} onClick={() => { setCoverage(option.value); setShown(STEP) }}>
                                {option.label} <b>{num(counts[option.value])}</b>
                            </button>
                        ))}
                    </div>
                    <div className="ml-auto flex flex-wrap items-center gap-2">
                        <label className="bk-search w-[220px]">
                            <SearchIcon className="size-3.5" />
                            <input className="bk-input" value={query} onChange={event => { setQuery(event.target.value); setShown(STEP) }} placeholder="Buscar producto o clave" aria-label="Buscar producto" />
                        </label>
                        <select className="bk-input w-auto" value={country ?? ''} onChange={event => onCountry((event.target.value || null) as StrategyCountry | null)} aria-label="País">
                            <option value="">México y Colombia</option>
                            <option value="MEX">México</option>
                            <option value="COL">Colombia</option>
                        </select>
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-border px-4 py-2 text-[11.5px] text-muted-foreground">
                    <span>Existencias de {agoLabel(gaps.generated_at) === 'hoy' ? `hoy a las ${new Date(gaps.generated_at).toLocaleTimeString('es-MX', { hour: 'numeric', minute: '2-digit' })}` : agoLabel(gaps.generated_at)}</span>
                    <button type="button" className="inline-flex items-center gap-1 font-bold text-primary hover:underline disabled:opacity-50" onClick={onRefresh} disabled={refreshing}>
                        {refreshing ? <Loader2Icon className="size-3 animate-spin" /> : <RefreshCwIcon className="size-3" />} Actualizar existencias
                    </button>
                    <button type="button" className="ml-auto inline-flex items-center gap-1 font-bold text-primary hover:underline disabled:opacity-50" onClick={copyList} disabled={!filtered.length}>
                        <CopyIcon className="size-3" /> Copiar esta lista ({num(filtered.length)})
                    </button>
                </div>

                {items.length === 0 ? (
                    <div className="p-4">
                        <Empty icon={<PackageSearchIcon className="size-7" />} title="Nadie tiene productos en existencia">
                            <p className="max-w-[48ch] text-[12.5px] text-muted-foreground">El tablero sale del inventario que ya guardaron las cuentas activas de paga. Cuando alguna cargue su inventario, aquí aparece qué producir.</p>
                        </Empty>
                    </div>
                ) : filtered.length === 0 ? (
                    <p className="px-5 py-8 text-center text-[13px] text-muted-foreground">
                        Nada con esos filtros. <button type="button" className="font-bold text-primary hover:underline" onClick={() => { setQuery(''); setCoverage('all') }}>Quitar filtros</button>
                    </p>
                ) : (
                    <div role="table" aria-label="Productos en existencia">
                        <div className="bk-gap hd" role="row">
                            <span>Producto</span><span>Cuentas</span><span>Valor</span><span>Versiones vigentes</span><span>La última</span><span />
                        </div>
                        {filtered.slice(0, shown).map(item => (
                            <div key={item.product_key} className="bk-gap" role="row">
                                <div className="flex min-w-0 items-center gap-3">
                                    {item.official_photo_url
                                        ? <img src={item.official_photo_url} alt="" loading="lazy" className="bk-gap-photo" />
                                        : <span className="bk-gap-photo none"><ImageOffIcon className="size-4" /></span>}
                                    <div className="min-w-0">
                                        <b className="block truncate text-[13.5px] font-extrabold" title={item.name}>{item.name}</b>
                                        <small className="block truncate text-[11px] text-muted-foreground">
                                            {num(item.units)} {item.units === 1 ? 'pieza' : 'piezas'}{item.countries.includes('COL') ? ` · ${item.countries.length > 1 ? 'México y Colombia' : 'Colombia'}` : ''}{item.skus.length ? ` · ${item.skus.slice(0, 2).join(', ')}` : ''}
                                        </small>
                                    </div>
                                </div>
                                <span className="n c-acc">{num(item.accounts)}</span>
                                <span className="n c-val">{money(item.value)}</span>
                                <span className="c-ver flex flex-wrap items-center gap-1.5">
                                    <span className={cn('bk-tag', item.versions === 0 ? 'hot' : item.versions === 1 ? 'warn' : 'ok')}>
                                        {item.versions === 0 ? 'Ninguna' : `${item.versions} ${item.versions === 1 ? 'versión' : 'versiones'}`}
                                    </span>
                                    {item.scheduled > 0 && <span className="bk-tag plain">+{item.scheduled} programada{item.scheduled === 1 ? '' : 's'}</span>}
                                </span>
                                <span className="n c-last">{item.last_published_at ? <>{dayLabel(item.last_published_at)}<small>{agoLabel(item.last_published_at)}</small></> : <small>—</small>}</span>
                                <span className="flex items-center justify-end gap-1.5">
                                    {(item.versions > 0 || item.scheduled > 0) && (
                                        <button type="button" className="bk-btn sm ghost" onClick={() => onOpenProduct(item.product_key, item.name)}>Ver</button>
                                    )}
                                    <button type="button" className="bk-btn sm" onClick={() => onAdd(item)}><PlusIcon className="size-3.5" /> Agregar versión</button>
                                </span>
                                <div className="c-mob">
                                    <span><b>{num(item.accounts)}</b> cuentas</span>
                                    <span><b>{money(item.value)}</b></span>
                                    <span><b>{item.versions}</b> {item.versions === 1 ? 'versión' : 'versiones'}{item.scheduled ? ` (+${item.scheduled} programada${item.scheduled === 1 ? '' : 's'})` : ''}</span>
                                    {item.last_published_at && <span>la última {dayLabel(item.last_published_at)}</span>}
                                </div>
                            </div>
                        ))}
                        {filtered.length > shown && (
                            <div className="flex justify-center p-3">
                                <button type="button" className="bk-btn sm" onClick={() => setShown(value => value + STEP * 2)}>
                                    Ver {num(Math.min(STEP * 2, filtered.length - shown))} más de {num(filtered.length - shown)}
                                </button>
                            </div>
                        )}
                    </div>
                )}
            </section>
        </div>
    )
}

export default GapsBoard
